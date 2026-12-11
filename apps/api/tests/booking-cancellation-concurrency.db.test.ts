import { randomUUID } from 'node:crypto';

import type {
  BookingHistoryResponse,
  BookingResponse,
} from '@evenity/contracts';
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
const contention = { timeout: 15_000 };

beforeAll(async () => {
  context = await createEventTestContext();
});

afterAll(async () => {
  await context?.close();
});

test(
  'restores five seats once when three cancellations queue for one booking',
  contention,
  async () => {
    const event = await createEvent(10);
    const bookingId = await confirm(event.id, 5);
    const laterApi = request(
      createApp({
        database: context.database,
        jwt: testJwt,
        clock: () => new Date(eventTime(1)),
      }),
    );

    const [first, ...retries] = await contendForEvent(
      context,
      event.id,
      async (queue) => {
        await queue(cancel(bookingId));
        await queue(
          laterApi
            .post(`/api/bookings/${bookingId}/cancel`)
            .auth(context.customerToken, { type: 'bearer' }),
        );
        await queue(cancel(bookingId));
      },
    );

    expect(first?.status).toBe(200);
    expect(first?.body.booking.cancelledAt).toBe(testClock().toISOString());
    expect(
      retries.map(({ status, body }) => [status, body.error.code]),
    ).toEqual([
      [409, 'BOOKING_ALREADY_CANCELLED'],
      [409, 'BOOKING_ALREADY_CANCELLED'],
    ]);
    await expectInventory(context, event.id, {
      capacity: 10,
      available: 10,
      confirmed: 0,
      bookings: 0,
    });
    await expect(
      context.database.booking.findMany({ where: { eventId: event.id } }),
    ).resolves.toMatchObject([
      {
        id: bookingId,
        ticketQuantity: 5,
        status: 'CANCELLED',
        cancelledAt: testClock(),
      },
    ]);
  },
);

test(
  'restores each concurrent cancellation and preserves an unrelated confirmation',
  contention,
  async () => {
    const event = await createEvent(10);
    const first = await confirm(event.id, 2);
    const second = await confirm(event.id, 3, context.adminToken);
    const untouched = await confirm(event.id, 1);

    const responses = await contendForEvent(
      context,
      event.id,
      async (queue) => {
        await queue(cancel(first));
        await queue(cancel(second, context.adminToken));
      },
    );

    expect(
      responses.map(({ status, body }) => [status, body.booking.id]),
    ).toEqual([
      [200, first],
      [200, second],
    ]);
    await expectInventory(context, event.id, {
      capacity: 10,
      available: 9,
      confirmed: 1,
      bookings: 1,
    });
    const records = await context.database.booking.findMany({
      where: { eventId: event.id },
    });
    expect(records).toHaveLength(3);
    expect(records).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: first,
          status: 'CANCELLED',
          ticketQuantity: 2,
        }),
        expect.objectContaining({
          id: second,
          status: 'CANCELLED',
          ticketQuantity: 3,
        }),
        expect.objectContaining({
          id: untouched,
          status: 'CONFIRMED',
          cancelledAt: null,
        }),
      ]),
    );
  },
);

test.each(['cancellation', 'new booking'] as const)(
  'uses committed availability when %s acquires the event lock first',
  contention,
  async (first) => {
    const event = await createEvent(5);
    const original = await confirm(event.id, 4);
    const cancellation = cancel(original);
    const purchase = book(event.id, 3, context.adminToken);
    const cancelsFirst = first === 'cancellation';

    const responses = await contendForEvent(
      context,
      event.id,
      async (queue) => {
        await queue(cancelsFirst ? cancellation : purchase);
        await queue(cancelsFirst ? purchase : cancellation);
      },
    );

    expect(responses.map(({ status }) => status)).toEqual(
      cancelsFirst ? [200, 201] : [409, 200],
    );
    if (!cancelsFirst)
      expect(responses[0]?.body.error.code).toBe('INSUFFICIENT_SEATS');
    await expectInventory(context, event.id, {
      capacity: 5,
      available: cancelsFirst ? 2 : 5,
      confirmed: cancelsFirst ? 3 : 0,
      bookings: cancelsFirst ? 1 : 0,
    });
    await expect(
      context.database.booking.findUniqueOrThrow({ where: { id: original } }),
    ).resolves.toMatchObject({ status: 'CANCELLED', ticketQuantity: 4 });
  },
);

test(
  'serializes cancellation with an administrator replenishing seats',
  contention,
  async () => {
    const event = await createEvent(10);
    const bookingId = await confirm(event.id, 4);

    const [cancelled, replenished] = await contendForEvent(
      context,
      event.id,
      async (queue) => {
        await queue(cancel(bookingId));
        await queue(
          context.api
            .post(`/api/events/${event.id}/add-seats`)
            .auth(context.adminToken, { type: 'bearer' })
            .send({ seats: 3 }),
        );
      },
    );

    expect(cancelled?.status).toBe(200);
    expect(cancelled?.body.booking).toMatchObject({
      id: bookingId,
      tickets: 4,
      status: 'CANCELLED',
    });
    expect(replenished?.status).toBe(200);
    expect(replenished?.body.event).toMatchObject({
      totalCapacity: 13,
      seatsAvailable: 13,
    });
    await expectInventory(context, event.id, {
      capacity: 13,
      available: 13,
      confirmed: 0,
      bookings: 0,
    });
  },
);

test.each(['cancellation', 'deletion'] as const)(
  'protects confirmed tickets and keeps cancelled history when %s obtains the lock first',
  contention,
  async (first) => {
    const owner = await context.registerCustomer();
    const event = await createEvent(5);
    const bookingId = await confirm(event.id, 2, owner.token);
    const cancellation = cancel(bookingId, owner.token);
    const deletion = () =>
      context.api
        .delete(`/api/events/${event.id}`)
        .auth(context.adminToken, { type: 'bearer' });
    const cancelsFirst = first === 'cancellation';

    const responses = await contendForEvent(
      context,
      event.id,
      async (queue) => {
        if (cancelsFirst) {
          await queue(cancellation);
          await queue(deletion());
        } else {
          await queue(deletion());
          await queue(cancellation);
        }
      },
    );

    expect(responses.map(({ status }) => status)).toEqual(
      cancelsFirst ? [200, 204] : [409, 200],
    );
    const stored = await expectInventory(context, event.id, {
      capacity: 5,
      available: 5,
      confirmed: 0,
      bookings: 0,
    });
    if (cancelsFirst) {
      expect(stored.deletedAt).toEqual(testClock());
    } else {
      expect(stored.deletedAt).toBeNull();
      expect(responses[0]?.body.error.code).toBe('EVENT_HAS_ACTIVE_BOOKINGS');
      await deletion().expect(204);
    }
    const history = await context.api
      .get('/api/bookings/me')
      .auth(owner.token, { type: 'bearer' })
      .expect(200);
    expect(history.body).toEqual({
      bookings: [
        {
          id: bookingId,
          eventId: event.id,
          tickets: 2,
          unitPriceMinor: 35_000,
          totalPriceMinor: '70000',
          currency: 'INR',
          bookedAt: testClock().toISOString(),
          cancelledAt: testClock().toISOString(),
          status: 'CANCELLED',
          event: {
            eventCode: event.eventCode,
            name: event.name,
            venue: event.venue,
            category: event.category,
            dateTime: event.dateTime,
          },
        },
      ],
    } satisfies BookingHistoryResponse);
    const search = await context.api
      .get('/api/events/search')
      .auth(owner.token, { type: 'bearer' })
      .query({ name: event.name })
      .expect(200);
    expect(search.body.events).not.toContainEqual(
      expect.objectContaining({ id: event.id }),
    );
    await context.api
      .post('/api/events')
      .auth(context.adminToken, { type: 'bearer' })
      .send(eventInput(event.eventCode))
      .expect(409);
  },
);

test.each(['cancellation', 'rescheduling'] as const)(
  'uses the current event schedule when %s locks the row first',
  contention,
  async (first) => {
    const event = await createEvent(5);
    const bookingId = await confirm(event.id, 2);
    const cancellation = cancel(bookingId);
    const reschedule = context.api
      .put(`/api/events/${event.id}`)
      .auth(context.adminToken, { type: 'bearer' })
      .send({ dateTime: eventTime(0) });
    const cancelsFirst = first === 'cancellation';

    const responses = await contendForEvent(
      context,
      event.id,
      async (queue) => {
        await queue(cancelsFirst ? cancellation : reschedule);
        await queue(cancelsFirst ? reschedule : cancellation);
      },
    );

    expect(responses.map(({ status }) => status)).toEqual(
      cancelsFirst ? [200, 200] : [200, 409],
    );
    if (cancelsFirst) {
      expect(responses[0]?.body.event.dateTime).toBe(event.dateTime);
    } else {
      expect(responses[1]?.body.error.code).toBe('EVENT_ALREADY_STARTED');
    }
    const stored = await expectInventory(context, event.id, {
      capacity: 5,
      available: cancelsFirst ? 5 : 3,
      confirmed: cancelsFirst ? 0 : 2,
      bookings: cancelsFirst ? 0 : 1,
    });
    expect(stored.dateTime).toEqual(testClock());
    await expect(
      context.database.booking.findUniqueOrThrow({ where: { id: bookingId } }),
    ).resolves.toMatchObject({
      status: cancelsFirst ? 'CANCELLED' : 'CONFIRMED',
      cancelledAt: cancelsFirst ? testClock() : null,
    });
  },
);

test(
  'rechecks ownership after waiting for the event lock',
  contention,
  async () => {
    const event = await createEvent(5);
    const bookingId = await confirm(event.id, 2);
    const other = await context.registerCustomer();

    const [response] = await contendForEvent(
      context,
      event.id,
      async (queue) => {
        await queue(cancel(bookingId));
        await context.database.booking.update({
          where: { id: bookingId },
          data: { userId: other.user.id },
        });
      },
    );

    expect(response?.status).toBe(404);
    expect(response?.body.error.code).toBe('BOOKING_NOT_FOUND');
    await expectInventory(context, event.id, {
      capacity: 5,
      available: 3,
      confirmed: 2,
      bookings: 1,
    });
    await expect(
      context.database.booking.findUniqueOrThrow({ where: { id: bookingId } }),
    ).resolves.toMatchObject({
      userId: other.user.id,
      status: 'CONFIRMED',
      cancelledAt: null,
    });
  },
);

function createEvent(seatsAvailable: number) {
  return context.createEvent(eventInput(randomUUID(), { seatsAvailable }));
}

function book(eventId: string, tickets: number, token: string) {
  return context.api
    .post(`/api/events/${eventId}/book`)
    .auth(token, { type: 'bearer' })
    .send({ tickets });
}

async function confirm(
  eventId: string,
  tickets: number,
  token = context.customerToken,
) {
  const response = await book(eventId, tickets, token).expect(201);
  const { booking }: BookingResponse = response.body;
  return booking.id;
}

function cancel(bookingId: string, token = context.customerToken) {
  return context.api
    .post(`/api/bookings/${bookingId}/cancel`)
    .auth(token, { type: 'bearer' });
}
