import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, expect, test } from 'vitest';

import { testClock } from './test-auth.ts';
import {
  createEventTestContext,
  eventInput,
  type EventTestContext,
} from './test-events.ts';

let context: EventTestContext;

beforeAll(async () => {
  context = await createEventTestContext();
});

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
