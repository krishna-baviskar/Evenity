import { randomUUID } from 'node:crypto';

import request from 'supertest';
import { afterAll, beforeAll, expect, test } from 'vitest';

import { createApp } from '../src/app.ts';
import { testClock, testJwt } from './test-auth.ts';
import { contendForEvent } from './test-event-lock.ts';
import {
  createEventTestContext,
  eventInput,
  eventTime,
  type EventTestContext,
} from './test-events.ts';
import { expectInventory } from './test-inventory.ts';

let context: EventTestContext;

beforeAll(async () => {
  context = await createEventTestContext();
});

test.each([
  ['in the past', eventTime(-1)],
  ['at the exact start', eventTime(0)],
  ['at the equivalent start with an offset', '2026-12-11T05:30:00+05:30'],
])('rejects a booking %s', async (_boundary, dateTime) => {
  const event = await context.createEvent(
    eventInput(randomUUID(), { dateTime, seatsAvailable: 2 }),
  );

  const response = await book(event.id, 1).expect(409);
  expect(response.body.error.code).toBe('EVENT_ALREADY_STARTED');
  await expect(
    context.database.event.findUniqueOrThrow({ where: { id: event.id } }),
  ).resolves.toMatchObject({ seatsAvailable: 2, totalCapacity: 2 });
  await expect(
    context.database.booking.count({ where: { eventId: event.id } }),
  ).resolves.toBe(0);
});

test(
  'rejects a booking when the event starts while the request waits for the lock',
  { timeout: 15_000 },
  async () => {
    let now = testClock();
    const api = request(
      createApp({ database: context.database, jwt: testJwt, clock: () => now }),
    );
    const event = await context.createEvent(
      eventInput(randomUUID(), { dateTime: eventTime(1), seatsAvailable: 2 }),
    );

    const [response] = await contendForEvent(
      context,
      event.id,
      async (queue) => {
        await queue(
          api
            .post(`/api/events/${event.id}/book`)
            .auth(context.customerToken, { type: 'bearer' })
            .send({ tickets: 1 }),
        );
        now = new Date(event.dateTime);
      },
    );

    expect(response?.status).toBe(409);
    expect(response?.body.error.code).toBe('EVENT_ALREADY_STARTED');
    await expect(
      context.database.event.findUniqueOrThrow({ where: { id: event.id } }),
    ).resolves.toMatchObject({ seatsAvailable: 2, totalCapacity: 2 });
    await expect(
      context.database.booking.count({ where: { eventId: event.id } }),
    ).resolves.toBe(0);
  },
);

afterAll(async () => {
  await context?.close();
});

function book(eventId: string, tickets: number, token = context.customerToken) {
  return context.api
    .post(`/api/events/${eventId}/book`)
    .auth(token, { type: 'bearer' })
    .send({ tickets });
}

test('confirms a booking for the caller and reserves its tickets', async () => {
  const event = await context.createEvent(
    eventInput(randomUUID(), { seatsAvailable: 5 }),
  );

  const response = await book(event.id, 2).expect(201);
  expect(response.body).toEqual({
    booking: {
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      eventId: event.id,
      tickets: 2,
      unitPriceMinor: 35_000,
      totalPriceMinor: '70000',
      currency: 'INR',
      bookedAt: testClock().toISOString(),
      status: 'CONFIRMED',
    },
    event: { name: event.name, venue: event.venue, dateTime: event.dateTime },
  });

  const connection = await context.connect();
  try {
    const { rows } = await connection.query(
      `SELECT id, event_id, user_id, ticket_quantity, unit_price_minor,
              total_price_minor, currency, booked_at, status
         FROM bookings WHERE event_id = $1`,
      [event.id],
    );
    expect(rows).toEqual([
      {
        id: response.body.booking.id,
        event_id: event.id,
        user_id: context.customerId,
        ticket_quantity: 2,
        unit_price_minor: 35_000,
        total_price_minor: '70000',
        currency: 'INR',
        booked_at: testClock(),
        status: 'CONFIRMED',
      },
    ]);
  } finally {
    await connection.end();
  }

  await expect(
    context.database.event.findUniqueOrThrow({ where: { id: event.id } }),
  ).resolves.toMatchObject({ seatsAvailable: 3, totalCapacity: 5 });
});

test.each([0, 1])(
  'rejects requests above the current availability of %i',
  async (seatsAvailable) => {
    const event = await context.createEvent(
      eventInput(randomUUID(), { seatsAvailable }),
    );

    const response = await book(event.id, 2).expect(409);
    expect(response.body.error.code).toBe('INSUFFICIENT_SEATS');
    await expectInventory(context, event.id, {
      capacity: seatsAvailable,
      available: seatsAvailable,
      confirmed: 0,
      bookings: 0,
    });
  },
);

test('uses committed inventory even when discovery showed more seats', async () => {
  const event = await context.createEvent(
    eventInput(randomUUID(), { seatsAvailable: 2 }),
  );
  const discovery = await context.api
    .get('/api/events')
    .auth(context.customerToken, { type: 'bearer' })
    .expect(200);
  expect(discovery.body.events).toContainEqual(event);
  await book(event.id, 1, context.adminToken).expect(201);

  const response = await book(event.id, 2).expect(409);
  expect(response.body.error.code).toBe('INSUFFICIENT_SEATS');
  await expectInventory(context, event.id, {
    capacity: 2,
    available: 1,
    confirmed: 1,
    bookings: 1,
  });
});

test.each([
  ['missing tickets', {}],
  ['zero tickets', { tickets: 0 }],
  ['negative tickets', { tickets: -1 }],
  ['a fractional count', { tickets: 1.5 }],
  ['a string count', { tickets: '1' }],
  ['a null count', { tickets: null }],
  ['a count above the integer limit', { tickets: 2_147_483_648 }],
  ['a user override', { tickets: 1, userId: randomUUID() }],
  ['a unit price override', { tickets: 1, unitPriceMinor: 0 }],
  ['a total price override', { tickets: 1, totalPriceMinor: '0' }],
  ['a currency override', { tickets: 1, currency: 'USD' }],
  ['a status override', { tickets: 1, status: 'CANCELLED' }],
  ['a role override', { tickets: 1, role: 'ADMIN' }],
  ['an inventory override', { tickets: 1, seatsAvailable: 500 }],
  ['the wrong request field', { quantity: 1 }],
] as const)('rejects %s without touching inventory', async (_label, body) => {
  const event = await context.createEvent(eventInput(randomUUID()));
  const response = await context.api
    .post(`/api/events/${event.id}/book`)
    .auth(context.customerToken, { type: 'bearer' })
    .send(body)
    .expect(400);
  expect(response.body.error.code).toBe('INVALID_INPUT');
  await expectInventory(context, event.id, {
    capacity: event.totalCapacity,
    available: event.seatsAvailable,
    confirmed: 0,
    bookings: 0,
  });
});

test.each([
  ['malformed', '{"tickets":', 400, 'INVALID_JSON'],
  [
    'oversized',
    JSON.stringify({ tickets: 1, extra: 'x'.repeat(8_192) }),
    413,
    'BODY_TOO_LARGE',
  ],
] as const)('rejects a %s JSON body', async (_label, body, status, code) => {
  const event = await context.createEvent(eventInput(randomUUID()));
  const response = await context.api
    .post(`/api/events/${event.id}/book`)
    .auth(context.customerToken, { type: 'bearer' })
    .type('json')
    .send(body)
    .expect(status);
  expect(response.body.error.code).toBe(code);
  await expectInventory(context, event.id, {
    capacity: event.totalCapacity,
    available: event.seatsAvailable,
    confirmed: 0,
    bookings: 0,
  });
});

test('rejects a malformed event identifier', async () => {
  const response = await book('not-a-uuid', 1).expect(400);
  expect(response.body.error.code).toBe('INVALID_INPUT');
});

test('rejects an unknown event', async () => {
  const response = await book(randomUUID(), 1).expect(404);
  expect(response.body.error.code).toBe('EVENT_NOT_FOUND');
});

test('rejects a logically deleted event without reserving seats', async () => {
  const event = await context.createEvent(
    eventInput(randomUUID(), { seatsAvailable: 3 }),
  );
  await context.api
    .delete(`/api/events/${event.id}`)
    .auth(context.adminToken, { type: 'bearer' })
    .expect(204);
  const response = await book(event.id, 1).expect(404);
  expect(response.body.error.code).toBe('EVENT_NOT_FOUND');
  await expectInventory(context, event.id, {
    capacity: 3,
    available: 3,
    confirmed: 0,
    bookings: 0,
  });
});

test.each(['missing', 'invalid', 'removed account', 'stale role'] as const)(
  'denies booking with %s authentication',
  async (credential) => {
    const event = await context.createEvent(
      eventInput(randomUUID(), { seatsAvailable: 3 }),
    );
    const call = context.api
      .post(`/api/events/${event.id}/book`)
      .send({ tickets: 1 });
    if (credential === 'invalid') call.auth('not-a-jwt', { type: 'bearer' });
    if (credential === 'removed account' || credential === 'stale role') {
      const { user, token } = await context.registerCustomer();
      const where = { id: user.id };
      if (credential === 'removed account')
        await context.database.user.delete({ where });
      else
        await context.database.user.update({ where, data: { role: 'ADMIN' } });
      call.auth(token, { type: 'bearer' });
    }

    const response = await call.expect(401);
    expect(response.body.error.code).toBe('AUTHENTICATION_REQUIRED');
    expect(response.headers['www-authenticate']).toBe('Bearer');
    await expectInventory(context, event.id, {
      capacity: 3,
      available: 3,
      confirmed: 0,
      bookings: 0,
    });
  },
);

test('lets an authenticated administrator reserve the last ticket for a free event', async () => {
  const event = await context.createEvent(
    eventInput(randomUUID(), { seatsAvailable: 1, ticketPriceMinor: 0 }),
  );
  const response = await book(event.id, 1, context.adminToken).expect(201);
  expect(response.body.booking).toMatchObject({
    tickets: 1,
    unitPriceMinor: 0,
    totalPriceMinor: '0',
    currency: 'INR',
  });
  const stored = await expectInventory(context, event.id, {
    capacity: 1,
    available: 0,
    confirmed: 1,
    bookings: 1,
  });
  expect(stored.bookings[0]).toMatchObject({
    userId: context.admin.id,
    unitPriceMinor: 0,
    totalPriceMinor: 0n,
  });
});

test('persists and serializes the largest supported booking total exactly', async () => {
  const maximum = 2_147_483_647;
  const event = await context.createEvent(
    eventInput(randomUUID(), {
      seatsAvailable: maximum,
      ticketPriceMinor: maximum,
    }),
  );
  const response = await book(event.id, maximum).expect(201);
  expect(response.body.booking).toMatchObject({
    tickets: maximum,
    unitPriceMinor: maximum,
    totalPriceMinor: '4611686014132420609',
  });
  const stored = await expectInventory(context, event.id, {
    capacity: maximum,
    available: 0,
    confirmed: maximum,
    bookings: 1,
  });
  expect(stored.bookings[0]?.totalPriceMinor).toBe(4_611_686_014_132_420_609n);
});

test('keeps historical pricing when the current event price changes', async () => {
  const event = await context.createEvent(
    eventInput(randomUUID(), { seatsAvailable: 4 }),
  );
  const first = await book(event.id, 2).expect(201);
  const where = { id: first.body.booking.id as string };
  const snapshot = await context.database.booking.findUniqueOrThrow({ where });
  const updated = await context.api
    .put(`/api/events/${event.id}`)
    .auth(context.adminToken, { type: 'bearer' })
    .send({ ticketPriceMinor: 38_000, name: 'Blue Hour Encore' })
    .expect(200);
  expect(updated.body.event).toMatchObject({
    seatsAvailable: 2,
    totalCapacity: 4,
    ticketPriceMinor: 38_000,
  });

  const second = await book(event.id, 1).expect(201);
  expect(second.body.booking).toMatchObject({
    unitPriceMinor: 38_000,
    totalPriceMinor: '38000',
  });
  expect(second.body.event.name).toBe('Blue Hour Encore');
  await expect(
    context.database.booking.findUniqueOrThrow({ where }),
  ).resolves.toEqual(snapshot);
  expect(snapshot).toMatchObject({
    unitPriceMinor: 35_000,
    totalPriceMinor: 70_000n,
  });
  await expectInventory(context, event.id, {
    capacity: 4,
    available: 1,
    confirmed: 3,
    bookings: 2,
  });
});

test('commits identical valid submissions as distinct reservations', async () => {
  const event = await context.createEvent(
    eventInput(randomUUID(), { seatsAvailable: 2 }),
  );
  const first = await book(event.id, 1).expect(201);
  const second = await book(event.id, 1).expect(201);
  expect(second.body.booking.id).not.toBe(first.body.booking.id);
  await expectInventory(context, event.id, {
    capacity: 2,
    available: 0,
    confirmed: 2,
    bookings: 2,
  });
});
