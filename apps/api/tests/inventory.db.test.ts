import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, expect, test } from 'vitest';

import {
  createEventTestContext,
  eventInput,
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
