import { randomUUID } from 'node:crypto';

import type { BookingDetails } from '@evenity/contracts';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';

import { createJwtService } from '../src/auth/tokens.ts';
import { testClock, testJwt } from './test-auth.ts';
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

test('keeps customer and administrator histories separate despite supplied owner identifiers', async () => {
  const event = await context.createEvent(eventInput(randomUUID()));
  const first = await context.registerCustomer();
  const second = await context.registerCustomer();
  const bookings = [];
  for (const token of [first.token, second.token, context.adminToken]) {
    const response = await book(event.id, token, 1).expect(201);
    bookings.push(response.body.booking.id as string);
  }

  for (const [index, account] of [
    { token: first.token, suppliedId: second.user.id },
    { token: second.token, suppliedId: first.user.id },
    { token: context.adminToken, suppliedId: first.user.id },
  ].entries()) {
    const response = await context.api
      .get('/api/bookings/me')
      .auth(account.token, { type: 'bearer' })
      .query({ userId: account.suppliedId })
      .set('X-User-Id', account.suppliedId)
      .send({ userId: account.suppliedId })
      .expect(200);
    expect(response.body.bookings).toMatchObject([{ id: bookings[index] }]);
  }
});

test('returns repeated bookings newest first and breaks timestamp ties by ascending UUID', async () => {
  const { token } = await context.registerCustomer();
  const event = await context.createEvent(eventInput(randomUUID()));
  const first = await book(event.id, token, 1).expect(201);
  const second = await book(event.id, token, 2).expect(201);
  const newest = await book(event.id, token, 3).expect(201);
  await context.database.booking.update({
    where: { id: newest.body.booking.id },
    data: { bookedAt: eventTime(1) },
  });
  const tiedBookings: BookingDetails[] = [
    first.body.booking,
    second.body.booking,
  ];
  tiedBookings.sort((left, right) => left.id.localeCompare(right.id));

  const response = await context.api
    .get('/api/bookings/me')
    .auth(token, { type: 'bearer' })
    .expect(200);

  expect(response.body.bookings).toMatchObject([
    { id: newest.body.booking.id, eventId: event.id, tickets: 3 },
    ...tiedBookings.map(({ id, tickets }) => ({
      id,
      eventId: event.id,
      tickets,
    })),
  ]);
});

test('keeps exact free and maximum-price bookings and reads current metadata for past events', async () => {
  const { token } = await context.registerCustomer();
  const maxInteger = 2_147_483_647;
  const paid = await context.createEvent(
    eventInput(randomUUID(), {
      seatsAvailable: maxInteger,
      ticketPriceMinor: maxInteger,
    }),
  );
  const free = await context.createEvent(
    eventInput(randomUUID(), { ticketPriceMinor: 0 }),
  );
  const paidBooking = await book(paid.id, token, maxInteger).expect(201);
  const freeBooking = await book(free.id, token, 1).expect(201);
  const updated = {
    eventCode: `updated-${randomUUID()}`,
    name: 'Morning Show',
    venue: 'New Hall',
    category: 'theatre',
    dateTime: eventTime(-1),
  };
  await context.api
    .put(`/api/events/${paid.id}`)
    .auth(context.adminToken, { type: 'bearer' })
    .send({ ...updated, ticketPriceMinor: 1 })
    .expect(200);

  const response = await context.api
    .get('/api/bookings/me')
    .auth(token, { type: 'bearer' })
    .expect(200);

  expect(response.body.bookings).toHaveLength(2);
  expect(response.body.bookings).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        id: paidBooking.body.booking.id,
        tickets: maxInteger,
        unitPriceMinor: maxInteger,
        totalPriceMinor: '4611686014132420609',
        event: { ...updated, eventCode: updated.eventCode.toUpperCase() },
      }),
      expect.objectContaining({
        id: freeBooking.body.booking.id,
        unitPriceMinor: 0,
        totalPriceMinor: '0',
      }),
    ]),
  );
});

test('rejects missing, malformed, expired and stale account credentials', async () => {
  const { user, token } = await context.registerCustomer();
  const expired = await createJwtService(
    testJwt,
    () => new Date(eventTime(-16)),
  ).issue(user);
  await context.database.user.delete({ where: { id: user.id } });

  // Use the suite’s live customer to verify the role check independently of deletion.
  const wrongRole = await createJwtService(testJwt, testClock).issue({
    id: context.customerId,
    role: 'ADMIN',
  });
  for (const authorization of [
    undefined,
    'Bearer malformed',
    `Bearer ${expired}`,
    `Bearer ${token}`,
    `Bearer ${wrongRole}`,
  ]) {
    const request = context.api.get('/api/bookings/me');
    if (authorization) request.set('Authorization', authorization);
    const response = await request
      .expect(401)
      .expect('WWW-Authenticate', 'Bearer');
    expect(response.body).toEqual({
      error: {
        code: 'AUTHENTICATION_REQUIRED',
        message: 'A valid bearer token is required.',
      },
    });
  }
});

test('sanitizes history query failures from the isolated database', async () => {
  const connection = await context.connect();
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    await connection.query(
      'ALTER TABLE bookings RENAME TO unavailable_history',
    );
    try {
      const response = await context.api
        .get('/api/bookings/me')
        .auth(context.customerToken, { type: 'bearer' })
        .expect(500);

      expect(response.body).toEqual({
        error: {
          code: 'INTERNAL_ERROR',
          message: 'An unexpected error occurred.',
        },
      });
      const requestId: unknown = response.headers['x-request-id'];
      expect(requestId).toMatch(/^[0-9a-f-]{36}$/);
      expect(log.mock.calls).toEqual([['Unhandled API error', { requestId }]]);
    } finally {
      await connection.query(
        'ALTER TABLE unavailable_history RENAME TO bookings',
      );
    }
  } finally {
    log.mockRestore();
    await connection.end();
  }
});

function book(eventId: string, token: string, tickets: number) {
  return context.api
    .post(`/api/events/${eventId}/book`)
    .auth(token, { type: 'bearer' })
    .send({ tickets });
}
