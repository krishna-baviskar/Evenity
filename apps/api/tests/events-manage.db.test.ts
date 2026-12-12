import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, expect, test } from 'vitest';

import { testClock } from './test-auth.ts';
import {
  createEventTestContext,
  eventInput,
  eventTime,
  type EventTestContext,
} from './test-events.ts';

let context: EventTestContext;

beforeAll(async () => {
  context = await createEventTestContext();
});

afterAll(async () => {
  await context?.close();
});

function update(id: string) {
  return context.api
    .put('/api/events/' + id)
    .auth(context.adminToken, { type: 'bearer' });
}

function remove(id: string) {
  return context.api
    .delete('/api/events/' + id)
    .auth(context.adminToken, { type: 'bearer' });
}

test('edits assigned sections while retaining seats added through inventory and their booking references', async () => {
  const event = await context.createEvent(eventInput('EXTRA-ROWS'));
  const layout = (seatsPerRow: number) => ({
    venueConfiguration: {
      venueType: 'cinema',
      bookingMode: 'ASSIGNED_SEATING',
      blocks: [
        {
          id: 'stalls',
          label: 'Stalls',
          rowLabels: ['A'],
          seatsPerRow,
          seatClass: 'classic',
        },
      ],
    },
  });
  const add = () =>
    context.api
      .post('/api/events/' + event.id + '/add-seats')
      .auth(context.adminToken, { type: 'bearer' })
      .send({ seats: 1 });
  await update(event.id).send(layout(3)).expect(200);
  await add().expect(200);
  const resized = await update(event.id).send(layout(2)).expect(200);
  expect(resized.body.event.totalCapacity).toBe(3);
  await add().expect(200);
  const saved = await context.database.eventSeat.findMany({
    where: { eventId: event.id },
    orderBy: { seatId: 'asc' },
  });
  expect(saved.map((s) => s.seatId)).toEqual(['A1', 'A2', 'EXT-4', 'EXT-5']);
  await context.api
    .post('/api/events/' + event.id + '/book')
    .auth(context.customerToken, { type: 'bearer' })
    .send({ tickets: 1, seatIds: ['EXT-4'] })
    .expect(201);
});

test('publishes and edits a configured venue larger than 8 KiB while limiting event metadata', async () => {
  const venueConfiguration = {
    venueType: 'cinema',
    bookingMode: 'ASSIGNED_SEATING',
    blocks: [
      {
        id: 'circle',
        label: 'Circle',
        rowLabels: ['A'],
        seatsPerRow: 2,
        seatClass: 'classic',
      },
    ],
    venueConfig: {
      accessibilityPaths: Array.from({ length: 100 }, (_, i) => ({
        id: 'route-' + i,
        label: 'Level access to the auditorium',
        waypoints: [
          [-2, 0, i],
          [2, 0, i + 1],
        ],
      })),
    },
  };
  expect(Buffer.byteLength(JSON.stringify(venueConfiguration))).toBeGreaterThan(
    8192,
  );
  const created = await context.api
    .post('/api/events')
    .auth(context.adminToken, { type: 'bearer' })
    .send({
      ...eventInput('LARGE-STUDIO', { seatsAvailable: 2 }),
      venueConfiguration,
    })
    .expect(201);
  await update(created.body.event.id)
    .send({ name: 'Updated', venueConfiguration })
    .expect(200);
  await update(created.body.event.id)
    .send({ name: 'x'.repeat(8192), venueConfiguration })
    .expect(413);
});

test('saves editor details and numbered seats together and preserves both when a booked layout is rejected', async () => {
  const event = await context.createEvent(eventInput('STUDIO-EDIT'));
  const block = {
    id: 'circle',
    label: 'Circle',
    rowLabels: ['A'],
    seatsPerRow: 3,
    seatClass: 'prime',
    seatNumberStart: 7,
  };
  const changes = {
    name: 'Studio premiere',
    venueConfiguration: {
      venueType: 'cinema',
      bookingMode: 'ASSIGNED_SEATING',
      blocks: [block],
    },
  };
  await update(event.id).send(changes).expect(200);
  await context.api
    .post('/api/events/' + event.id + '/book')
    .auth(context.customerToken, { type: 'bearer' })
    .send({ tickets: 1, seatIds: ['A8'] })
    .expect(201);
  await update(event.id)
    .send({ ...changes, name: 'Rejected title' })
    .expect(409);
  const saved = await context.database.event.findUniqueOrThrow({
    where: { id: event.id },
    include: { eventSeats: { orderBy: { seatNumber: 'asc' } } },
  });
  expect(saved).toMatchObject({
    name: changes.name,
    totalCapacity: 3,
    seatsAvailable: 2,
  });
  expect(saved.eventSeats.map((s) => s.seatId)).toEqual(['A7', 'A8', 'A9']);
  expect(saved.eventSeats[1]?.activeBookingId).toBeTruthy();
});

test('an administrator modifies event details and preserves identity, history and inventory', async () => {
  const original = await context.createEvent(eventInput('UPDATE-DETAILS'));
  const changes = {
    name: 'Encore',
    venue: 'New Hall',
    category: ' Theatre ',
    dateTime: eventTime(180 + 330).replace(/Z$/, '+05:30'),
    ticketPriceMinor: 5_000,
  };
  const response = await update(original.id).send(changes).expect(200);
  expect(response.body).toEqual({
    event: {
      ...original,
      ...changes,
      category: 'theatre',
      dateTime: eventTime(180),
      updatedAt: expect.any(String),
    },
  });
  const stored = await context.database.event.findUniqueOrThrow({
    where: { id: original.id },
  });
  expect(stored).toMatchObject({
    ...response.body.event,
    dateTime: new Date(eventTime(180)),
    createdAt: new Date(original.createdAt),
    updatedAt: new Date(response.body.event.updatedAt),
    deletedAt: null,
  });
});

test('a partial update changes only the supplied fields and can reuse its own code', async () => {
  const original = await context.createEvent(eventInput('UPDATE-PARTIAL'));
  const renamed = await update(original.id)
    .send({ name: 'After Hours' })
    .expect(200);
  expect(renamed.body.event).toEqual({
    ...original,
    name: 'After Hours',
    updatedAt: expect.any(String),
  });
  for (const eventCode of [' better.code ', 'BeTtEr.CoDe']) {
    const response = await update(original.id).send({ eventCode }).expect(200);
    expect(response.body.event).toEqual({
      ...renamed.body.event,
      eventCode: 'BETTER.CODE',
      updatedAt: expect.any(String),
    });
  }
});

test('rejects a conflicting event code update without partially modifying either event', async () => {
  const reserved = await context.createEvent(eventInput('RESERVED-CODE'));
  const target = await context.createEvent(eventInput('CHANGEABLE-CODE'));
  const query = {
    where: { id: { in: [reserved.id, target.id] } },
    orderBy: { id: 'asc' as const },
  };
  const before = await context.database.event.findMany(query);

  const response = await update(target.id)
    .send({
      eventCode: '  Reserved-Code ',
      name: 'Should not persist',
      ticketPriceMinor: 50,
    })
    .expect(409);
  expect(response.body).toEqual({
    error: {
      code: 'EVENT_CODE_CONFLICT',
      message: 'An event with this code already exists.',
    },
  });
  await expect(context.database.event.findMany(query)).resolves.toEqual(before);
});

test.each([
  ['an empty patch', {}],
  [
    'invalid values for multiple fields',
    { name: 'Acceptable Name', venue: ' ', ticketPriceMinor: -50 },
  ],
  ['an invalid schedule', { dateTime: '2030-03-04T00:00:00' }],
  ['an unknown field', { id: randomUUID() }],
  ['an available-seat edit', { name: 'Renamed', seatsAvailable: 1 }],
  ['a capacity edit', { totalCapacity: 49 }],
] as const)(
  'rejects %s without changing the event',
  async (_description, patch) => {
    const original = await context.createEvent(eventInput(randomUUID()));
    const where = { id: original.id };
    const before = await context.database.event.findUniqueOrThrow({ where });
    const response = await update(original.id).send(patch).expect(400);
    expect(response.body.error.code).toBe('INVALID_INPUT');
    await expect(
      context.database.event.findUniqueOrThrow({ where }),
    ).resolves.toEqual(before);
  },
);

test.each(['not-a-uuid', '%ZZ'])(
  'rejects invalid event identifier %s',
  async (id) => {
    const response = await update(id).send({ name: 'Renamed' }).expect(400);
    expect(response.body.error.code).toBe('INVALID_INPUT');
  },
);

test('an administrator receives 404 for a nonexistent or logically deleted event', async () => {
  const event = await context.createEvent(eventInput('UPDATE-DELETED'));
  const where = { id: event.id };
  const original = await context.database.event.update({
    where,
    data: { deletedAt: testClock() },
  });
  for (const id of [randomUUID(), event.id]) {
    const response = await update(id).send({ name: 'Renamed' }).expect(404);
    expect(response.body.error.code).toBe('EVENT_NOT_FOUND');
  }
  await expect(
    context.database.event.findUniqueOrThrow({ where }),
  ).resolves.toEqual(original);
});

test('an administrator logically deletes an event and ordinary discovery keeps only its active peer', async () => {
  const name = 'Deletion Fixture';
  const target = await context.createEvent(
    eventInput('DELETE-TARGET', { name }),
  );
  const peer = await context.createEvent(eventInput('DELETE-PEER', { name }));
  const where = { id: target.id };
  const original = await context.database.event.findUniqueOrThrow({ where });

  const deleted = await remove(target.id).expect(204);
  expect(deleted.text).toBe('');
  const retained = await context.database.event.findUniqueOrThrow({ where });
  expect(retained).toEqual({
    ...original,
    deletedAt: testClock(),
    updatedAt: expect.any(Date),
  });

  const listed = await context.api
    .get('/api/events')
    .auth(context.customerToken, { type: 'bearer' })
    .expect(200);
  expect(listed.body.events).toContainEqual(peer);
  expect(listed.body.events).not.toContainEqual(
    expect.objectContaining({ id: target.id }),
  );
  const searched = await context.api
    .get('/api/events/search')
    .query({ name })
    .auth(context.customerToken, { type: 'bearer' })
    .expect(200);
  expect(searched.body).toEqual({ events: [peer] });

  const rejected = await update(target.id)
    .send({ name: 'New name' })
    .expect(404);
  expect(rejected.body.error.code).toBe('EVENT_NOT_FOUND');
  await expect(
    context.database.event.findUniqueOrThrow({ where }),
  ).resolves.toEqual(retained);
});

test('keeps the code of a logically deleted event reserved for both creation and updates', async () => {
  const original = await context.createEvent(eventInput('RETAINED-CODE'));
  const other = await context.createEvent(eventInput('ACTIVE-CODE'));
  await remove(original.id).expect(204);

  const createConflict = await context.api
    .post('/api/events')
    .auth(context.adminToken, { type: 'bearer' })
    .send(eventInput(' retained-code '))
    .expect(409);
  const updateConflict = await update(other.id)
    .send({ eventCode: 'retained-code' })
    .expect(409);
  expect(createConflict.body.error.code).toBe('EVENT_CODE_CONFLICT');
  expect(updateConflict.body).toEqual(createConflict.body);
  await expect(
    context.database.event.findUnique({
      where: { eventCode: original.eventCode },
    }),
  ).resolves.toMatchObject({ id: original.id, deletedAt: testClock() });
  await expect(
    context.database.event.findUnique({ where: { id: other.id } }),
  ).resolves.toMatchObject({ eventCode: other.eventCode, deletedAt: null });
});

test('returns 404 for an unknown or already deleted event without changing its deletion timestamp', async () => {
  const event = await context.createEvent(eventInput('DELETE-RETRY'));
  const where = { id: event.id };
  await remove(event.id).expect(204);
  const saved = await context.database.event.findUniqueOrThrow({ where });

  for (const id of [event.id, randomUUID()]) {
    const repeated = await remove(id).expect(404);
    expect(repeated.body.error.code).toBe('EVENT_NOT_FOUND');
  }
  await expect(
    context.database.event.findUniqueOrThrow({ where }),
  ).resolves.toEqual(saved);
});

test(
  'an update blocked by a concurrent deletion cannot modify the deleted row',
  { timeout: 15_000 },
  async () => {
    const event = await context.createEvent(eventInput('UPDATE-RACE'));
    const connection = await context.connect();
    let pending: Promise<Awaited<ReturnType<typeof update>>> | undefined;
    try {
      await connection.query('BEGIN');
      await connection.query(
        'UPDATE events SET deleted_at = $1 WHERE id = $2',
        [testClock(), event.id],
      );
      pending = update(event.id)
        .send({ name: 'Racing update' })
        .then((response) => response);
      await expect
        .poll(
          async () => {
            const { rows } = await connection.query<{ blocked: boolean }>(
              'SELECT EXISTS (SELECT 1 FROM pg_locks WHERE NOT granted ' +
                'AND pg_backend_pid() = ANY(pg_blocking_pids(pid))) AS blocked',
            );
            return rows[0]?.blocked;
          },
          { timeout: 5_000 },
        )
        .toBe(true);
      await connection.query('COMMIT');
    } finally {
      await connection.end();
      await pending;
    }

    const response = await pending;
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('EVENT_NOT_FOUND');
    await expect(
      context.database.event.findUnique({ where: { id: event.id } }),
    ).resolves.toMatchObject({
      name: event.name,
      deletedAt: testClock(),
    });
  },
);

test('rejects deletion with a malformed event ID', async () => {
  const response = await remove('not-a-uuid').expect(400);
  expect(response.body.error.code).toBe('INVALID_INPUT');
});

test.each([
  ['no token', 401, 'AUTHENTICATION_REQUIRED'],
  ['customer token', 403, 'INSUFFICIENT_PERMISSIONS'],
] as const)(
  'denies deletion with %s and leaves the event intact',
  async (credential, status, code) => {
    const event = await context.createEvent(eventInput(randomUUID()));
    const where = { id: event.id };
    const before = await context.database.event.findUniqueOrThrow({ where });
    const call = context.api.delete('/api/events/' + event.id);
    if (credential === 'customer token')
      call.auth(context.customerToken, { type: 'bearer' });
    const response = await call.expect(status);
    expect(response.body.error.code).toBe(code);
    await expect(
      context.database.event.findUniqueOrThrow({ where }),
    ).resolves.toEqual(before);
  },
);

test.each([
  ['no token', 401, 'AUTHENTICATION_REQUIRED'],
  ['customer token', 403, 'INSUFFICIENT_PERMISSIONS'],
] as const)(
  'denies an update with %s and leaves the original intact',
  async (credential, status, code) => {
    const event = await context.createEvent(eventInput(randomUUID()));
    const call = context.api
      .put('/api/events/' + event.id)
      .send({ name: 'Renamed' });
    if (credential === 'customer token')
      call.auth(context.customerToken, { type: 'bearer' });
    const response = await call.expect(status);
    expect(response.body.error.code).toBe(code);
    await expect(
      context.database.event.findUnique({ where: { id: event.id } }),
    ).resolves.toMatchObject({ name: event.name });
  },
);
