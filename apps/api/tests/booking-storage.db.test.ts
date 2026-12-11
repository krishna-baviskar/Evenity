import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, expect, test, vi } from 'vitest';

import { testClock } from './test-auth.ts';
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

function book(id: string, tickets: number) {
  return context.api
    .post(`/api/events/${id}/book`)
    .auth(context.customerToken, { type: 'bearer' })
    .send({ tickets });
}

const bookingFixture = {
  ticketQuantity: 2,
  unitPrice: 35_000,
  totalPrice: '70000',
  currency: 'INR',
  bookedAt: testClock(),
  status: 'CONFIRMED',
  cancelledAt: null as Date | null,
};

test.each([
  [
    'nonpositive quantity',
    { ticketQuantity: 0, totalPrice: '0' },
    { code: '23514', constraint: 'bookings_quantity_positive' },
  ],
  [
    'negative unit price',
    { unitPrice: -1, totalPrice: '0' },
    { code: '23514' },
  ],
  [
    'negative total price',
    { unitPrice: -35_000, totalPrice: '-70000' },
    { code: '23514', constraint: 'bookings_total_price_nonnegative' },
  ],
  [
    'mismatched prices',
    { totalPrice: '70001' },
    { code: '23514', constraint: 'bookings_total_matches_quantity' },
  ],
  [
    'invalid currency',
    { currency: 'USD' },
    { code: '23514', constraint: 'bookings_currency_inr' },
  ],
  ['invalid status', { status: 'PENDING' }, { code: '22P02' }],
  [
    'a missing cancellation time',
    { status: 'CANCELLED' },
    { code: '23514', constraint: 'bookings_cancellation_matches_status' },
  ],
  [
    'a cancellation timestamp for a confirmation',
    { cancelledAt: testClock() },
    { code: '23514', constraint: 'bookings_cancellation_matches_status' },
  ],
  [
    'a missing user',
    { userId: randomUUID() },
    { code: '23503', constraint: 'bookings_user_id_fkey' },
  ],
  [
    'a missing event',
    { eventId: randomUUID() },
    { code: '23503', constraint: 'bookings_event_id_fkey' },
  ],
] as const)(
  'rejects %s at the database boundary',
  async (_label, overrides, error) => {
    const event = await context.createEvent(eventInput(randomUUID()));
    const data = {
      ...bookingFixture,
      eventId: event.id,
      userId: context.customerId,
      ...overrides,
    };
    const connection = await context.connect();
    try {
      await expect(
        connection.query(
          `INSERT INTO bookings (event_id, user_id, ticket_quantity, unit_price_minor,
                             total_price_minor, currency, booked_at, status, cancelled_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            data.eventId,
            data.userId,
            data.ticketQuantity,
            data.unitPrice,
            data.totalPrice,
            data.currency,
            data.bookedAt,
            data.status,
            data.cancelledAt,
          ],
        ),
      ).rejects.toMatchObject(error);
    } finally {
      await connection.end();
    }
  },
);

test('restricts deleting an event row or user row referenced by a booking', async () => {
  const event = await context.createEvent(
    eventInput(randomUUID(), { seatsAvailable: 2 }),
  );
  await book(event.id, 1).expect(201);
  const connection = await context.connect();
  try {
    await expect(
      connection.query('DELETE FROM events WHERE id = $1', [event.id]),
    ).rejects.toMatchObject({
      code: '23001',
      constraint: 'bookings_event_id_fkey',
    });
    await expect(
      connection.query('DELETE FROM users WHERE id = $1', [context.customerId]),
    ).rejects.toMatchObject({
      code: '23001',
      constraint: 'bookings_user_id_fkey',
    });
  } finally {
    await connection.end();
  }
  await expectInventory(context, event.id, {
    capacity: 2,
    available: 1,
    confirmed: 1,
    bookings: 1,
  });
});

test('rolls back the seat decrement when booking persistence fails', async () => {
  const event = await context.createEvent(
    eventInput(randomUUID(), { seatsAvailable: 3 }),
  );
  const connection = await context.connect();
  try {
    // The test write fails only if it sees the earlier seat decrement inside the transaction.
    await connection.query(`
      CREATE FUNCTION fail_booking_write() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM events
          WHERE id = NEW.event_id AND available_seats = total_capacity - NEW.ticket_quantity
        ) THEN
          RAISE EXCEPTION 'isolated booking persistence failure';
        END IF;
        RETURN NEW;
      END;
      $$;
      CREATE TRIGGER fail_booking_write BEFORE INSERT ON bookings
      FOR EACH ROW EXECUTE FUNCTION fail_booking_write();
    `);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const response = await book(event.id, 2).expect(500);
      expect(response.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
      expect(response.body).toEqual({
        error: {
          code: 'INTERNAL_ERROR',
          message: 'An unexpected error occurred.',
        },
      });
      expect(log.mock.calls).toEqual([
        [
          'Unhandled API error',
          { requestId: response.headers['x-request-id'] },
        ],
      ]);
      await expectInventory(context, event.id, {
        capacity: 3,
        available: 3,
        confirmed: 0,
        bookings: 0,
      });
      await expect(
        context.database.booking.count({ where: { eventId: event.id } }),
      ).resolves.toBe(0);
    } finally {
      log.mockRestore();
      await connection.query('DROP TRIGGER fail_booking_write ON bookings');
    }
  } finally {
    await connection.end();
  }
  await book(event.id, 2).expect(201);
  await expectInventory(context, event.id, {
    capacity: 3,
    available: 1,
    confirmed: 2,
    bookings: 1,
  });
});
