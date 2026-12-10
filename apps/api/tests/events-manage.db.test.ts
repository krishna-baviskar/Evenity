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
    orderBy: { id: 'asc' },
  } as const;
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
