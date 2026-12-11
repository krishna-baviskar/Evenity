import { execFile, type ExecException } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import type { BookingResponse } from '@evenity/contracts';
import { afterEach, beforeEach, expect, test } from 'vitest';

import { testClock } from './test-auth.ts';
import {
  createEventTestContext,
  eventInput,
  type EventTestContext,
} from './test-events.ts';

const execute = promisify(execFile);
const command = fileURLToPath(
  new URL('../src/commands/audit-bookings.ts', import.meta.url),
);
let context: EventTestContext;

beforeEach(async () => {
  context = await createEventTestContext();
});
afterEach(async () => {
  await context?.close();
});

async function audit(expectedCode: number) {
  const result = await execute(process.execPath, [command], {
    env: { ...process.env, DATABASE_URL: context.connectionString },
    timeout: 15_000,
  }).then(
    ({ stdout, stderr }) => ({ code: 0, stdout, stderr }),
    ({
      code,
      stdout,
      stderr,
    }: ExecException & { stdout: string; stderr: string }) => ({
      code,
      stdout,
      stderr,
    }),
  );
  expect(result.stderr, 'audit runs without stderr diagnostics').toBe('');
  expect(result.code).toBe(expectedCode);
  return JSON.parse(result.stdout);
}

async function book(id: string, tickets: number) {
  const result = await context.api
    .post('/api/events/' + id + '/book')
    .auth(context.customerToken, { type: 'bearer' })
    .send({ tickets })
    .expect(201);
  return (result.body as BookingResponse).booking;
}

test('audits exact maximum pricing and logically deleted history, then reports drift without repairs', async () => {
  const maximum = 2_147_483_647;
  const full = await context.createEvent(
    eventInput('AUDIT-MAX', {
      seatsAvailable: maximum,
      ticketPriceMinor: maximum,
    }),
  );
  const maxBooking = await book(full.id, maximum);
  expect(maxBooking.totalPriceMinor).toBe('4611686014132420609');

  const closed = await context.createEvent(
    eventInput('AUDIT-CLOSED', { seatsAvailable: 10 }),
  );
  const former = await book(closed.id, 2);
  await context.api
    .post('/api/bookings/' + former.id + '/cancel')
    .auth(context.customerToken, { type: 'bearer' })
    .expect(200);
  await context.api
    .delete('/api/events/' + closed.id)
    .auth(context.adminToken, { type: 'bearer' })
    .expect(204);

  expect(await audit(0)).toEqual({
    version: 1,
    ok: true,
    eventsChecked: '2',
    bookingsChecked: '2',
    eventDiscrepancies: [],
    bookingDiscrepancies: [],
  });

  await context.database.event.update({
    where: { id: closed.id },
    data: { seatsAvailable: 9 },
  });
  const earlier = new Date(testClock().getTime() - 1000);
  await context.database.booking.update({
    where: { id: former.id },
    data: { cancelledAt: earlier },
  });

  expect(await audit(1)).toMatchObject({
    ok: false,
    eventDiscrepancies: [
      {
        id: closed.id,
        totalCapacity: 10,
        seatsAvailable: 9,
        confirmedTickets: '0',
        codes: ['CAPACITY_MISMATCH'],
      },
    ],
    bookingDiscrepancies: [
      { id: former.id, codes: ['CANCELLATION_BEFORE_BOOKING'] },
    ],
  });
  expect(
    await context.database.event.findUniqueOrThrow({
      where: { id: closed.id },
    }),
  ).toMatchObject({ seatsAvailable: 9, totalCapacity: 10 });
  expect(
    await context.database.booking.findUniqueOrThrow({
      where: { id: former.id },
    }),
  ).toMatchObject({ cancelledAt: earlier, status: 'CANCELLED' });
});

test('reports invalid booking products, statuses and orphaned references in an isolated schema', async () => {
  const event = await context.createEvent(eventInput('AUDIT-ORPHAN'));
  const booking = await book(event.id, 2);

  // Bypass selected checks only in this disposable schema to exercise the auditor.
  await context.database.$executeRaw`
    ALTER TABLE bookings
      DROP CONSTRAINT bookings_total_matches_quantity,
      DROP CONSTRAINT bookings_cancellation_matches_status,
      DROP CONSTRAINT bookings_user_id_fkey,
      DROP CONSTRAINT bookings_event_id_fkey
  `;
  await context.database.booking.update({
    where: { id: booking.id },
    data: {
      userId: randomUUID(),
      eventId: randomUUID(),
      totalPriceMinor: 1n,
      cancelledAt: testClock(),
    },
  });

  expect(await audit(1)).toMatchObject({
    ok: false,
    bookingDiscrepancies: [
      {
        id: booking.id,
        codes: [
          'PRICE_PRODUCT_MISMATCH',
          'STATUS_TIMESTAMP_MISMATCH',
          'MISSING_USER',
          'MISSING_EVENT',
        ],
      },
    ],
  });
});
