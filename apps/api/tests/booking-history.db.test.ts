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

test('returns an empty booking history for an authenticated account without bookings', async () => {
  const { token } = await context.registerCustomer();

  const response = await context.api
    .get('/api/bookings/me')
    .auth(token, { type: 'bearer' })
    .expect(200);

  expect(response.body).toEqual({ bookings: [] });
});

test('returns only the caller’s bookings with the public ticket and event fields', async () => {
  const event = await context.createEvent(eventInput(randomUUID()));
  const other = await context.registerCustomer();
  const ownBooking = await book(event.id, context.customerToken, 2).expect(201);
  const otherBooking = await book(event.id, other.token, 1).expect(201);

  const response = await context.api
    .get('/api/bookings/me')
    .auth(context.customerToken, { type: 'bearer' })
    .expect(200);

  expect(response.body).toEqual({
    bookings: [
      {
        id: ownBooking.body.booking.id,
        eventId: event.id,
        tickets: 2,
        unitPriceMinor: 35_000,
        totalPriceMinor: '70000',
        currency: 'INR',
        bookedAt: testClock().toISOString(),
        status: 'CONFIRMED',
        cancelledAt: null,
        event: {
          eventCode: event.eventCode,
          name: event.name,
          venue: event.venue,
          category: event.category,
          dateTime: event.dateTime,
        },
      },
    ],
  });
  expect(response.text).not.toContain(otherBooking.body.booking.id);
});

function book(eventId: string, token: string, tickets: number) {
  return context.api
    .post(`/api/events/${eventId}/book`)
    .auth(token, { type: 'bearer' })
    .send({ tickets });
}
