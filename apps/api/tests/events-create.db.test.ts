import { afterAll, beforeAll, expect, test, vi } from 'vitest';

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

test('publishes the event and its assigned seats together, allowing correction of a rejected layout under the same code', async () => {
  const input = eventInput('PUBLISH-SEATS', { seatsAvailable: 2 });
  const block = {
    id: 'stalls',
    label: 'Stalls',
    rowLabels: ['A'],
    seatsPerRow: 2,
    seatClass: 'classic',
  };
  const publish = (rows: string[]) =>
    context.api
      .post('/api/events')
      .auth(context.adminToken, { type: 'bearer' })
      .send({
        ...input,
        venueConfiguration: {
          bookingMode: 'ASSIGNED_SEATING',
          venueType: 'theatre',
          blocks: [{ ...block, rowLabels: rows }],
        },
      });

  await publish(['A', 'A']).expect(400);
  expect(
    await context.database.event.count({
      where: { eventCode: input.eventCode },
    }),
  ).toBe(0);
  const created = await publish(['A']).expect(201);
  expect(created.body.event).toMatchObject({
    bookingMode: 'ASSIGNED_SEATING',
    seatsAvailable: 2,
    totalCapacity: 2,
  });
  const seats = await context.api
    .get('/api/events/' + created.body.event.id + '/seats')
    .auth(context.customerToken, { type: 'bearer' })
    .expect(200);
  expect(
    seats.body.seats.map((seat: { seatId: string }) => seat.seatId),
  ).toEqual(['A1', 'A2']);
  expect(seats.body.venueLayout.venueType).toBe('theatre');
});

test('a database error on a different unique index returns generic diagnostics and rolls back the insert', async () => {
  const original = await context.createEvent(
    eventInput('DB-ERROR-ORIGINAL', { name: 'Integrity Fixture' }),
  );
  const connection = await context.connect();
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  try {
    await connection.query(
      "CREATE UNIQUE INDEX fixture_event_name_key ON events (name) WHERE name = 'Integrity Fixture'",
    );
    const response = await context.api
      .post('/api/events')
      .auth(context.adminToken, { type: 'bearer' })
      .send(eventInput('DB-ERROR-REJECTED', { name: original.name }))
      .expect(500);
    const requestId = response.headers['x-request-id'];
    expect(requestId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
    expect(response.body).toEqual({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred.',
      },
    });
    expect(log).toHaveBeenCalledExactlyOnceWith('Unhandled API error', {
      requestId,
    });
    await expect(
      context.database.event.findUnique({
        where: { eventCode: 'DB-ERROR-REJECTED' },
      }),
    ).resolves.toBeNull();
  } finally {
    log.mockRestore();
    try {
      await connection.query('DROP INDEX IF EXISTS fixture_event_name_key');
    } finally {
      await connection.end();
    }
  }
});

test('an administrator creates a persistent event with initialized capacity', async () => {
  const event = eventInput('BLUE-01');
  const created = await context.createEvent(event);

  const connection = await context.connect();
  try {
    const { rows } = await connection.query(
      'SELECT id, code AS "eventCode", name, venue, category, ' +
        'starts_at AS "dateTime", ticket_price_minor AS "ticketPriceMinor", ' +
        'available_seats AS "seatsAvailable", total_capacity AS "totalCapacity", ' +
        'created_at AS "createdAt", updated_at AS "updatedAt" ' +
        'FROM events WHERE id = $1 AND deleted_at IS NULL',
      [created.id],
    );
    expect(rows).toEqual([
      {
        ...event,
        id: expect.stringMatching(/^[\da-f-]{36}$/),
        dateTime: new Date(event.dateTime),
        totalCapacity: event.seatsAvailable,
        createdAt: expect.any(Date),
        updatedAt: expect.any(Date),
      },
    ]);
    expect({ event: created }).toEqual({
      event: JSON.parse(JSON.stringify(rows[0])),
    });
  } finally {
    await connection.end();
  }
});

test('accepts historical, free and zero-capacity events and stores a normalized representation', async () => {
  const event = eventInput('  Past_01  ', {
    name: '  Past Event  ',
    venue: '   Past Venue ',
    category: '  Community Meetup ',
    dateTime: eventTime(-60 + 330).replace(/Z$/, '+05:30'),
    ticketPriceMinor: 0,
    seatsAvailable: 0,
  });
  const created = await context.createEvent(event);
  expect(created).toMatchObject({
    eventCode: 'PAST_01',
    name: 'Past Event',
    venue: 'Past Venue',
    category: 'community meetup',
    dateTime: eventTime(-60),
    ticketPriceMinor: 0,
    seatsAvailable: 0,
    totalCapacity: 0,
  });
});

test('rejects a duplicate normalized code and preserves the original event', async () => {
  const original = await context.createEvent(eventInput('DUPLICATE-01'));
  const duplicate = await context.api
    .post('/api/events')
    .auth(context.adminToken, { type: 'bearer' })
    .send(eventInput(' duplicate-01 ', { name: 'Conflicting event' }))
    .expect(409);

  expect(duplicate.body).toEqual({
    error: {
      code: 'EVENT_CODE_CONFLICT',
      message: 'An event with this code already exists.',
    },
  });
  const stored = await context.database.event.findMany({
    where: { eventCode: original.eventCode },
  });
  expect(stored).toHaveLength(1);
  expect(stored[0]).toMatchObject({ id: original.id, name: original.name });
});

test(
  'concurrent requests for one code contend on separate PostgreSQL connections',
  { timeout: 15_000 },
  async () => {
    const connection = await context.connect();
    const eventCode = 'CONCURRENT-01';
    let attempts:
      Promise<Awaited<ReturnType<typeof context.api.post>>[]> | undefined;
    try {
      await connection.query('BEGIN');
      await connection.query('LOCK TABLE events IN SHARE MODE');
      attempts = Promise.all(
        ['First request', 'Second request'].map((name) =>
          context.api
            .post('/api/events')
            .auth(context.adminToken, { type: 'bearer' })
            .send(eventInput(eventCode, { name })),
        ),
      );
      await expect
        .poll(
          async () => {
            const { rows } = await connection.query<{ waiting: number }>(
              "SELECT count(DISTINCT pid)::int AS waiting FROM pg_locks WHERE relation = 'events'::regclass " +
                "AND mode = 'RowExclusiveLock' AND NOT granted",
            );
            return rows[0]?.waiting;
          },
          { timeout: 5_000 },
        )
        .toBe(2);
    } finally {
      await connection.end();
      await attempts;
    }

    const responses = await attempts;
    expect(responses.map(({ status }) => status).sort()).toEqual([201, 409]);
    const created = responses.find(({ status }) => status === 201);
    const rejected = responses.find(({ status }) => status === 409);
    expect(rejected?.body.error.code).toBe('EVENT_CODE_CONFLICT');

    const stored = await context.database.event.findMany({
      where: { eventCode },
    });
    expect(stored).toHaveLength(1);
    expect(stored[0]?.id).toBe(created?.body.event.id);
    expect(stored[0]?.name).toBe(created?.body.event.name);
  },
);

test.each([
  ['no token', 401, 'AUTHENTICATION_REQUIRED'],
  ['customer token', 403, 'INSUFFICIENT_PERMISSIONS'],
] as const)(
  'denies creation with %s during authorization',
  async (credential, status, code) => {
    const input = eventInput('DENIED-CREATE');
    const call = context.api.post('/api/events').send(input);
    if (credential === 'customer token')
      call.auth(context.customerToken, { type: 'bearer' });
    const response = await call.expect(status);
    expect(response.body.error.code).toBe(code);
    await expect(
      context.database.event.findUnique({
        where: { eventCode: input.eventCode },
      }),
    ).resolves.toBeNull();
  },
);

test.each([
  ['missing data', '{}', 400, 'INVALID_INPUT'],
  [
    'an invalid field',
    JSON.stringify(eventInput('INVALID', { venue: ' ' })),
    400,
    'INVALID_INPUT',
  ],
  [
    'an unknown field',
    JSON.stringify({ ...eventInput('INVALID'), totalCapacity: 80 }),
    400,
    'INVALID_INPUT',
  ],
  ['malformed JSON', '{"eventCode":', 400, 'INVALID_JSON'],
  [
    'an oversized body',
    JSON.stringify({ name: 'x'.repeat(8192) }),
    413,
    'BODY_TOO_LARGE',
  ],
] as const)(
  'rejects %s during creation without persisting an event',
  async (_label, body, status, code) => {
    const count = await context.database.event.count();
    const response = await context.api
      .post('/api/events')
      .auth(context.adminToken, { type: 'bearer' })
      .type('json')
      .send(body)
      .expect(status);
    expect(response.body.error.code).toBe(code);
    await expect(context.database.event.count()).resolves.toBe(count);
  },
);

test.each([
  [
    'code format',
    ['bad-code', 'Name', 'Venue', 'concert', 0, 0, 1],
    'events_code_format',
  ],
  [
    'required name',
    ['DB-CHECK', ' \t\n', 'Venue', 'concert', 0, 0, 1],
    'events_name_required',
  ],
  [
    'required venue',
    ['DB-CHECK', 'Name', ' ', 'concert', 0, 0, 1],
    'events_venue_required',
  ],
  [
    'required category',
    ['DB-CHECK', 'Name', 'Venue', '', 0, 0, 1],
    'events_category_required',
  ],
  [
    'nonnegative price',
    ['DB-CHECK', 'Name', 'Venue', 'concert', -1, 0, 1],
    'events_price_nonnegative',
  ],
  [
    'nonnegative capacity',
    ['DB-CHECK', 'Name', 'Venue', 'concert', 0, 0, -1],
    'events_capacity_nonnegative',
  ],
  [
    'nonnegative seats',
    ['DB-CHECK', 'Name', 'Venue', 'concert', 0, -1, 1],
    'events_seats_within_capacity',
  ],
  [
    'seats within capacity',
    ['DB-CHECK', 'Name', 'Venue', 'concert', 0, 2, 1],
    'events_seats_within_capacity',
  ],
] as const)(
  'PostgreSQL enforces %s independently of HTTP validation',
  async (_label, fields, constraint) => {
    const connection = await context.connect();
    try {
      await expect(
        connection.query(
          'INSERT INTO events (code, name, venue, category, ticket_price_minor, available_seats, total_capacity, starts_at) ' +
            'VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
          [...fields, eventTime(60)],
        ),
      ).rejects.toMatchObject({ code: '23514', constraint });
    } finally {
      await connection.end();
    }
  },
);
