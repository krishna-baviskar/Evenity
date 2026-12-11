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
