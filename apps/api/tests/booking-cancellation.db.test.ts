import { randomUUID } from 'node:crypto';

import type { BookingDetails } from '@evenity/contracts';
import request from 'supertest';
import { afterAll, beforeAll, expect, test } from 'vitest';

import { createApp } from '../src/app.ts';
import { testJwt } from './test-auth.ts';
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

test.each(['absent', 'empty JSON'] as const)(
  'cancels an owned booking and restores its original tickets with an %s body',
  async (body) => {
    const event = await context.createEvent(
      eventInput(randomUUID(), { seatsAvailable: 5 }),
    );
    const booking = await book(event.id, 2);
    await context.api
      .put(`/api/events/${event.id}`)
      .auth(context.adminToken, { type: 'bearer' })
      .send({ ticketPriceMinor: 1 })
      .expect(200);
    const cancelledAt = eventTime(1);
    const api = request(
      createApp({
        database: context.database,
        jwt: testJwt,
        clock: () => new Date(cancelledAt),
      }),
    );
    const cancellation = api
      .post(`/api/bookings/${booking.id}/cancel`)
      .auth(context.customerToken, { type: 'bearer' });
    if (body === 'empty JSON') cancellation.send({});

    const response = await cancellation.expect(200);

    expect(response.body).toEqual({
      booking: { ...booking, status: 'CANCELLED', cancelledAt },
      event: {
        eventCode: event.eventCode,
        name: event.name,
        venue: event.venue,
        category: event.category,
        dateTime: event.dateTime,
      },
    });
    await expectInventory(context, event.id, {
      capacity: 5,
      available: 5,
      confirmed: 0,
      bookings: 0,
    });
    await expect(
      context.database.booking.findMany({ where: { eventId: event.id } }),
    ).resolves.toEqual([
      {
        id: booking.id,
        eventId: event.id,
        userId: context.customerId,
        ticketQuantity: 2,
        unitPriceMinor: 35_000,
        totalPriceMinor: 70_000n,
        currency: 'INR',
        bookedAt: new Date(booking.bookedAt),
        status: 'CANCELLED',
        cancelledAt: new Date(cancelledAt),
      },
    ]);
  },
);

test('returns the same sanitized 404 for non-owned and unknown bookings', async () => {
  const event = await context.createEvent(
    eventInput(randomUUID(), { seatsAvailable: 5 }),
  );
  const booking = await book(event.id, 2);
  const { token } = await context.registerCustomer();

  for (const [id, caller] of [
    [booking.id, token],
    [booking.id, context.adminToken],
    [randomUUID(), context.customerToken],
  ] as const) {
    const response = await cancel(id, caller).expect(404);
    expect(response.body).toEqual({
      error: { code: 'BOOKING_NOT_FOUND', message: 'Booking not found.' },
    });
  }

  await expectInventory(context, event.id, {
    capacity: 5,
    available: 3,
    confirmed: 2,
    bookings: 1,
  });
  await expect(
    context.database.booking.findUniqueOrThrow({ where: { id: booking.id } }),
  ).resolves.toMatchObject({ status: 'CONFIRMED', cancelledAt: null });
});

test.each([
  ['active', false],
  ['logically deleted', true],
] as const)(
  'rejects a second cancellation for an %s event without changing the first result',
  async (_state, deleted) => {
    const event = await context.createEvent(
      eventInput(randomUUID(), { seatsAvailable: 5 }),
    );
    const booking = await book(event.id, 5);
    const first = await cancel(booking.id).expect(200);
    if (deleted) {
      await context.api
        .delete(`/api/events/${event.id}`)
        .auth(context.adminToken, { type: 'bearer' })
        .expect(204);
    }

    const laterApi = request(
      createApp({
        database: context.database,
        jwt: testJwt,
        clock: () => new Date(eventTime(1)),
      }),
    );
    const retry = await laterApi
      .post(`/api/bookings/${booking.id}/cancel`)
      .auth(context.customerToken, { type: 'bearer' })
      .expect(409);

    expect(retry.body).toEqual({
      error: {
        code: 'BOOKING_ALREADY_CANCELLED',
        message: 'The booking has already been cancelled.',
      },
    });
    await expectInventory(context, event.id, {
      capacity: 5,
      available: 5,
      confirmed: 0,
      bookings: 0,
    });
    const persisted = await context.database.booking.findMany({
      where: { eventId: event.id },
    });
    expect(persisted).toMatchObject([
      {
        id: booking.id,
        status: 'CANCELLED',
        cancelledAt: new Date(first.body.booking.cancelledAt),
      },
    ]);
  },
);

async function book(
  eventId: string,
  tickets: number,
  token = context.customerToken,
) {
  const response = await context.api
    .post(`/api/events/${eventId}/book`)
    .auth(token, { type: 'bearer' })
    .send({ tickets })
    .expect(201);
  return response.body.booking as BookingDetails;
}

function cancel(bookingId: string, token = context.customerToken) {
  return context.api
    .post(`/api/bookings/${bookingId}/cancel`)
    .auth(token, { type: 'bearer' });
}
