import { randomUUID } from 'node:crypto';

import type { BookingDetails } from '@evenity/contracts';
import request from 'supertest';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';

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

  await expectStillConfirmed(booking);
});

test('checks authentication before validating cancellation input', async () => {
  const event = await context.createEvent(
    eventInput(randomUUID(), { seatsAvailable: 5 }),
  );
  const booking = await book(event.id, 2);
  const path = `/api/bookings/${booking.id}/cancel`;

  for (const request of [
    context.api.post(path),
    context.api.post(path).auth('malformed', { type: 'bearer' }),
  ]) {
    const response = await request
      .send({ status: 'CANCELLED' })
      .expect(401)
      .expect('WWW-Authenticate', 'Bearer');
    expect(response.body.error.code).toBe('AUTHENTICATION_REQUIRED');
  }
  await expectStillConfirmed(booking);
});

test('rejects an invalid cancellation UUID', async () => {
  const response = await cancel('invalid-uuid').expect(400);
  expect(response.body).toEqual({
    error: { code: 'INVALID_INPUT', message: 'Provide a valid booking ID.' },
  });
});

test('rejects client-supplied cancellation fields and invalid bodies without changing the booking', async () => {
  const event = await context.createEvent(
    eventInput(randomUUID(), { seatsAvailable: 5 }),
  );
  const booking = await book(event.id, 2);
  for (const fields of [
    { userId: context.customerId },
    { eventId: event.id },
    { tickets: 1 },
    { quantity: 1 },
    { unitPriceMinor: 0 },
    { status: 'CANCELLED' },
    { cancelledAt: eventTime(0) },
  ]) {
    const response = await cancel(booking.id).send(fields).expect(400);
    expect(response.body).toEqual({
      error: {
        code: 'INVALID_INPUT',
        message: 'Send no body or an empty JSON object.',
      },
    });
  }

  const array = await cancel(booking.id).send([]).expect(400);
  expect(array.body.error.code).toBe('INVALID_INPUT');
  const wrongMedia = await cancel(booking.id)
    .type('text')
    .send('{}')
    .expect(400);
  expect(wrongMedia.body.error.code).toBe('INVALID_INPUT');
  const malformed = await cancel(booking.id).type('json').send('{').expect(400);
  expect(malformed.body.error.code).toBe('INVALID_JSON');
  const oversized = await cancel(booking.id)
    .send({ extra: 'x'.repeat(8192) })
    .expect(413);
  expect(oversized.body.error.code).toBe('BODY_TOO_LARGE');
  await expectStillConfirmed(booking);
});

test.each([
  ['active', false],
  ['logically deleted', true],
] as const)(
  'rejects a second cancellation when the event is %s without changing the first result',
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

test.each([
  ['at the exact start', 0],
  ['after the start', 1],
] as const)(
  'rejects cancellation %s',
  async (_boundary, millisecondsAfterStart) => {
    const event = await context.createEvent(
      eventInput(randomUUID(), { seatsAvailable: 5, dateTime: eventTime(1) }),
    );
    const booking = await book(event.id, 2);
    const now = new Date(Date.parse(event.dateTime) + millisecondsAfterStart);
    const api = request(
      createApp({ database: context.database, jwt: testJwt, clock: () => now }),
    );

    const response = await api
      .post(`/api/bookings/${booking.id}/cancel`)
      .auth(context.customerToken, { type: 'bearer' })
      .expect(409);

    expect(response.body.error.code).toBe('EVENT_ALREADY_STARTED');
    await expectStillConfirmed(booking);
  },
);

test('can cancel one millisecond before the authoritative event start', async () => {
  const event = await context.createEvent(
    eventInput(randomUUID(), { seatsAvailable: 5, dateTime: eventTime(1) }),
  );
  const booking = await book(event.id, 2);
  const now = new Date(Date.parse(event.dateTime) - 1);
  const api = request(
    createApp({ database: context.database, jwt: testJwt, clock: () => now }),
  );

  const response = await api
    .post(`/api/bookings/${booking.id}/cancel`)
    .auth(context.customerToken, { type: 'bearer' })
    .expect(200);

  expect(response.body.booking.cancelledAt).toBe(now.toISOString());
  await expectInventory(context, event.id, {
    capacity: 5,
    available: 5,
    confirmed: 0,
    bookings: 0,
  });
});

test(
  'rejects cancellation if the event starts while PostgreSQL holds the event lock',
  { timeout: 15_000 },
  async () => {
    let now = testClock();
    const api = request(
      createApp({ database: context.database, jwt: testJwt, clock: () => now }),
    );
    const event = await context.createEvent(
      eventInput(randomUUID(), { seatsAvailable: 5, dateTime: eventTime(1) }),
    );
    const booking = await book(event.id, 2);

    const [response] = await contendForEvent(
      context,
      event.id,
      async (queue) => {
        await queue(
          api
            .post(`/api/bookings/${booking.id}/cancel`)
            .auth(context.customerToken, { type: 'bearer' }),
        );
        now = new Date(event.dateTime);
      },
    );

    expect(response?.status).toBe(409);
    expect(response?.body.error.code).toBe('EVENT_ALREADY_STARTED');
    await expectStillConfirmed(booking);
  },
);

test('rejects a confirmed booking associated with a deleted event', async () => {
  const event = await context.createEvent(
    eventInput(randomUUID(), { seatsAvailable: 5 }),
  );
  const booking = await book(event.id, 2);
  // The HTTP deletion guard prevents this state. Exercise an out-of-band change in this schema.
  await context.database.event.update({
    where: { id: event.id },
    data: { deletedAt: testClock() },
  });

  const response = await cancel(booking.id).expect(409);

  expect(response.body.error.code).toBe('BOOKING_CANCELLATION_NOT_ALLOWED');
  await expectStillConfirmed(booking);
});

test.each([2, 4])(
  'rejects inconsistent inventory with %i seats available',
  async (seatsAvailable) => {
    const event = await context.createEvent(
      eventInput(randomUUID(), { seatsAvailable: 5 }),
    );
    const booking = await book(event.id, 2);
    await context.database.event.update({
      where: { id: event.id },
      data: { seatsAvailable },
    });
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const response = await cancel(booking.id).expect(500);
      expect(response.body).toEqual({
        error: {
          code: 'INTERNAL_ERROR',
          message: 'An unexpected error occurred.',
        },
      });
      expect(response.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
      await expect(
        context.database.booking.findUniqueOrThrow({
          where: { id: booking.id },
        }),
      ).resolves.toMatchObject({ status: 'CONFIRMED', cancelledAt: null });
      await expect(
        context.database.event.findUniqueOrThrow({ where: { id: event.id } }),
      ).resolves.toMatchObject({ totalCapacity: 5, seatsAvailable });
    } finally {
      log.mockRestore();
    }
  },
);

test('rolls back the booking transition when PostgreSQL rejects seat restoration', async () => {
  const event = await context.createEvent(
    eventInput(randomUUID(), { seatsAvailable: 5 }),
  );
  const booking = await book(event.id, 2);
  const connection = await context.connect();
  try {
    // Fail only when the same transaction has already written the cancellation.
    await connection.query(`
      CREATE FUNCTION fail_seat_restoration() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.available_seats > OLD.available_seats AND EXISTS (
          SELECT 1 FROM bookings
          WHERE event_id = NEW.id AND status = 'CANCELLED' AND cancelled_at IS NOT NULL
        ) THEN
          RAISE EXCEPTION 'isolated seat restoration failure';
        END IF;
        RETURN NEW;
      END;
      $$;
      CREATE TRIGGER fail_seat_restoration BEFORE UPDATE OF available_seats ON events
      FOR EACH ROW EXECUTE FUNCTION fail_seat_restoration();
    `);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const response = await cancel(booking.id).expect(500);
      const requestId: unknown = response.headers['x-request-id'];
      expect(requestId).toMatch(/^[0-9a-f-]{36}$/);
      expect(response.body).toEqual({
        error: {
          code: 'INTERNAL_ERROR',
          message: 'An unexpected error occurred.',
        },
      });
      expect(log.mock.calls).toEqual([['Unhandled API error', { requestId }]]);
      await expectStillConfirmed(booking);
      await expect(
        context.database.booking.count({ where: { eventId: event.id } }),
      ).resolves.toBe(1);
    } finally {
      log.mockRestore();
      await connection.query(`
        DROP TRIGGER fail_seat_restoration ON events;
        DROP FUNCTION fail_seat_restoration();
      `);
    }
  } finally {
    await connection.end();
  }

  const response = await cancel(booking.id).expect(200);
  expect(response.body.booking).toMatchObject({
    id: booking.id,
    status: 'CANCELLED',
    cancelledAt: testClock().toISOString(),
  });
  await expectInventory(context, event.id, {
    capacity: 5,
    available: 5,
    confirmed: 0,
    bookings: 0,
  });
});

async function expectStillConfirmed(booking: BookingDetails) {
  await expectInventory(context, booking.eventId, {
    capacity: 5,
    available: 3,
    confirmed: 2,
    bookings: 1,
  });
  await expect(
    context.database.booking.findUniqueOrThrow({ where: { id: booking.id } }),
  ).resolves.toMatchObject({ status: 'CONFIRMED', cancelledAt: null });
}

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
