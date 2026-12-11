import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, expect, test } from 'vitest';

import { testClock } from './test-auth.ts';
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

afterAll(async () => {
  await context?.close();
});

function addSeats(eventId: string, seats: number) {
  return context.api
    .post(`/api/events/${eventId}/add-seats`)
    .auth(context.adminToken, { type: 'bearer' })
    .send({ seats });
}

test('adds a seat to a sold-out event while preserving the confirmed booking', async () => {
  const event = await context.createEvent(
    eventInput(randomUUID(), { seatsAvailable: 1 }),
  );
  const booked = await context.api
    .post(`/api/events/${event.id}/book`)
    .auth(context.customerToken, { type: 'bearer' })
    .send({ tickets: 1 })
    .expect(201);
  const where = { id: booked.body.booking.id as string };
  const booking = await context.database.booking.findUniqueOrThrow({ where });

  const response = await addSeats(event.id, 1).expect(200);
  expect(response.body).toEqual({
    event: {
      ...event,
      seatsAvailable: 1,
      totalCapacity: 2,
      updatedAt: expect.any(String),
    },
  });
  await expectInventory(context, event.id, {
    capacity: 2,
    available: 1,
    confirmed: 1,
    bookings: 1,
  });
  await expect(
    context.database.booking.findUniqueOrThrow({ where }),
  ).resolves.toEqual(booking);
});

test('accepts the capacity boundary and rejects the next addition without changing inventory', async () => {
  const maximumCapacity = 2_147_483_647;
  const event = await context.createEvent(
    eventInput(randomUUID(), { seatsAvailable: maximumCapacity - 1 }),
  );
  await context.api
    .post(`/api/events/${event.id}/book`)
    .auth(context.customerToken, { type: 'bearer' })
    .send({ tickets: 1 })
    .expect(201);
  const boundary = await addSeats(event.id, 1).expect(200);
  expect(boundary.body.event).toMatchObject({
    totalCapacity: maximumCapacity,
    seatsAvailable: maximumCapacity - 1,
  });

  const response = await addSeats(event.id, 1).expect(409);
  expect(response.body.error.code).toBe('INVENTORY_LIMIT_EXCEEDED');
  await expectInventory(context, event.id, {
    capacity: maximumCapacity,
    available: maximumCapacity - 1,
    confirmed: 1,
    bookings: 1,
  });
});

test('rejects deletion while confirmed bookings exist and preserves the active event', async () => {
  const event = await context.createEvent(
    eventInput(randomUUID(), { seatsAvailable: 4 }),
  );
  await context.api
    .post(`/api/events/${event.id}/book`)
    .auth(context.customerToken, { type: 'bearer' })
    .send({ tickets: 2 })
    .expect(201);

  const response = await context.api
    .delete(`/api/events/${event.id}`)
    .auth(context.adminToken, { type: 'bearer' })
    .expect(409);
  expect(response.body.error.code).toBe('EVENT_HAS_ACTIVE_BOOKINGS');
  const stored = await expectInventory(context, event.id, {
    capacity: 4,
    available: 2,
    confirmed: 2,
    bookings: 1,
  });
  expect(stored.deletedAt).toBeNull();
});

test('allows administrators to replenish a historical active event', async () => {
  const event = await context.createEvent(
    eventInput(randomUUID(), { seatsAvailable: 2, dateTime: eventTime(-60) }),
  );
  const response = await addSeats(event.id, 10).expect(200);
  expect(response.body.event).toMatchObject({
    dateTime: event.dateTime,
    seatsAvailable: 12,
    totalCapacity: 12,
  });
  await expectInventory(context, event.id, {
    capacity: 12,
    available: 12,
    confirmed: 0,
    bookings: 0,
  });
});

test.each([
  ['missing seats', {}],
  ['zero seats', { seats: 0 }],
  ['negative seats', { seats: -1 }],
  ['a fractional count', { seats: 1.25 }],
  ['a string count', { seats: '1' }],
  ['a null count', { seats: null }],
  ['a count above the integer limit', { seats: 2_147_483_648 }],
  ['a capacity override', { seats: 1, totalCapacity: 300 }],
] as const)('rejects adding %s', async (_label, body) => {
  const event = await context.createEvent(
    eventInput(randomUUID(), { seatsAvailable: 4 }),
  );
  const response = await context.api
    .post(`/api/events/${event.id}/add-seats`)
    .auth(context.adminToken, { type: 'bearer' })
    .send(body)
    .expect(400);
  expect(response.body.error.code).toBe('INVALID_INPUT');
  await expectInventory(context, event.id, {
    capacity: 4,
    available: 4,
    confirmed: 0,
    bookings: 0,
  });
});

test.each([
  ['malformed', '{"seats":', 400, 'INVALID_JSON'],
  [
    'oversized',
    JSON.stringify({ seats: 1, extra: 'x'.repeat(8_192) }),
    413,
    'BODY_TOO_LARGE',
  ],
] as const)(
  'rejects a %s replenishment body',
  async (_label, body, status, code) => {
    const event = await context.createEvent(
      eventInput(randomUUID(), { seatsAvailable: 4 }),
    );
    const response = await context.api
      .post(`/api/events/${event.id}/add-seats`)
      .auth(context.adminToken, { type: 'bearer' })
      .type('json')
      .send(body)
      .expect(status);
    expect(response.body.error.code).toBe(code);
    await expectInventory(context, event.id, {
      capacity: 4,
      available: 4,
      confirmed: 0,
      bookings: 0,
    });
  },
);

test.each([
  ['missing', 401, 'AUTHENTICATION_REQUIRED'],
  ['invalid', 401, 'AUTHENTICATION_REQUIRED'],
  ['customer', 403, 'INSUFFICIENT_PERMISSIONS'],
] as const)(
  'denies seats to a caller with %s credentials',
  async (credential, status, code) => {
    const event = await context.createEvent(
      eventInput(randomUUID(), { seatsAvailable: 4 }),
    );
    const call = context.api
      .post(`/api/events/${event.id}/add-seats`)
      .send({ seats: 1 });
    if (credential === 'invalid') call.auth('not-a-jwt', { type: 'bearer' });
    if (credential === 'customer')
      call.auth(context.customerToken, { type: 'bearer' });
    const response = await call.expect(status);
    expect(response.body.error.code).toBe(code);
    await expectInventory(context, event.id, {
      capacity: 4,
      available: 4,
      confirmed: 0,
      bookings: 0,
    });
  },
);

test('rejects adding seats for a malformed event identifier', async () => {
  const response = await addSeats('not-a-uuid', 1).expect(400);
  expect(response.body.error.code).toBe('INVALID_INPUT');
});

test('rejects adding seats for an unknown event', async () => {
  const response = await addSeats(randomUUID(), 1).expect(404);
  expect(response.body.error.code).toBe('EVENT_NOT_FOUND');
});

test('rejects replenishment for a logically deleted event', async () => {
  const event = await context.createEvent(
    eventInput(randomUUID(), { seatsAvailable: 4 }),
  );
  await context.api
    .delete(`/api/events/${event.id}`)
    .auth(context.adminToken, { type: 'bearer' })
    .expect(204);
  const response = await addSeats(event.id, 1).expect(404);
  expect(response.body.error.code).toBe('EVENT_NOT_FOUND');
  await expectInventory(context, event.id, {
    capacity: 4,
    available: 4,
    confirmed: 0,
    bookings: 0,
  });
});

test('deletes an event with only cancelled history and keeps its booking relationship', async () => {
  const event = await context.createEvent(
    eventInput(randomUUID(), { seatsAvailable: 4 }),
  );
  const booking = await context.database.booking.create({
    data: {
      eventId: event.id,
      userId: context.customerId,
      ticketQuantity: 1,
      unitPriceMinor: 35_000,
      totalPriceMinor: 35_000n,
      status: 'CANCELLED',
      currency: 'INR',
      bookedAt: testClock(),
      cancelledAt: testClock(),
    },
  });
  await context.api
    .delete(`/api/events/${event.id}`)
    .auth(context.adminToken, { type: 'bearer' })
    .expect(204);

  const stored = await expectInventory(context, event.id, {
    capacity: 4,
    available: 4,
    confirmed: 0,
    bookings: 0,
  });
  expect(stored.deletedAt).toEqual(testClock());
  await expect(
    context.database.booking.findUniqueOrThrow({ where: { id: booking.id } }),
  ).resolves.toEqual(booking);
});

test('rejects direct inventory fields in event updates after booking', async () => {
  const event = await context.createEvent(
    eventInput(randomUUID(), { seatsAvailable: 4 }),
  );
  await context.api
    .post(`/api/events/${event.id}/book`)
    .auth(context.customerToken, { type: 'bearer' })
    .send({ tickets: 2 })
    .expect(201);
  const response = await context.api
    .put(`/api/events/${event.id}`)
    .auth(context.adminToken, { type: 'bearer' })
    .send({ name: 'Attempted overwrite', seatsAvailable: 4, totalCapacity: 4 })
    .expect(400);
  expect(response.body.error.code).toBe('INVALID_INPUT');
  const stored = await expectInventory(context, event.id, {
    capacity: 4,
    available: 2,
    confirmed: 2,
    bookings: 1,
  });
  expect(stored.name).toBe(event.name);
});
