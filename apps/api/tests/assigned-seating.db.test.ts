import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, expect, test } from 'vitest';

import { auditBookingIntegrity } from '../src/bookings/integrity-audit.ts';
import { contendForEvent } from './test-event-lock.ts';
import {
  createEventTestContext,
  eventInput,
  type EventTestContext,
} from './test-events.ts';
import { expectInventory } from './test-inventory.ts';

let context: EventTestContext;
let secondCustomerToken: string;

const sampleAssignedLayout = {
  bookingMode: 'ASSIGNED_SEATING' as const,
  venueType: 'cinema' as const,
  blocks: [
    {
      id: 'centre',
      label: 'Centre Orchestra',
      rowLabels: ['A', 'B'],
      seatsPerRow: 4,
      seatClass: 'prime',
    },
  ],
};

beforeAll(async () => {
  context = await createEventTestContext();
  const second = await context.registerCustomer();
  secondCustomerToken = second.token;
});

afterAll(async () => {
  await context?.close();
});

async function createAssignedEvent() {
  const event = await context.createEvent(
    eventInput(randomUUID(), { ticketPriceMinor: 45_000, seatsAvailable: 8 }),
  );
  const configured = await context.api
    .put(`/api/events/${event.id}/venue`)
    .auth(context.adminToken, { type: 'bearer' })
    .send(sampleAssignedLayout)
    .expect(200);
  expect(configured.body.venue.bookingMode).toBe('ASSIGNED_SEATING');
  expect(configured.body.venue.totalSeats).toBe(8);
  return event;
}

test('atomically reserves multiple assigned seats, exposes seat map availability and passes integrity audit', async () => {
  const event = await createAssignedEvent();

  const initialMap = await context.api
    .get(`/api/events/${event.id}/seats`)
    .auth(context.customerToken, { type: 'bearer' })
    .expect(200);
  expect(initialMap.body.bookingMode).toBe('ASSIGNED_SEATING');
  expect(initialMap.body.seats).toHaveLength(8);
  expect(
    initialMap.body.seats.every((s: { available: boolean }) => s.available),
  ).toBe(true);

  const booked = await context.api
    .post(`/api/events/${event.id}/book`)
    .auth(context.customerToken, { type: 'bearer' })
    .send({ tickets: 2, seatIds: ['A2', 'A3'] })
    .expect(201);

  expect(booked.body.booking).toMatchObject({
    eventId: event.id,
    tickets: 2,
    unitPriceMinor: 45_000,
    totalPriceMinor: '90000',
    status: 'CONFIRMED',
    seatIds: ['A2', 'A3'],
  });

  const updatedMap = await context.api
    .get(`/api/events/${event.id}/seats`)
    .auth(context.customerToken, { type: 'bearer' })
    .expect(200);
  const unavailable = updatedMap.body.seats
    .filter((s: { available: boolean }) => !s.available)
    .map((s: { seatId: string }) => s.seatId);
  expect(unavailable).toEqual(['A2', 'A3']);

  await expectInventory(context, event.id, {
    capacity: 8,
    available: 6,
    confirmed: 2,
    bookings: 1,
  });

  const history = await context.api
    .get('/api/bookings/me')
    .auth(context.customerToken, { type: 'bearer' })
    .expect(200);
  const entry = history.body.bookings.find(
    (b: { id: string }) => b.id === booked.body.booking.id,
  );
  expect(entry.seatIds).toEqual(['A2', 'A3']);

  const audit = await auditBookingIntegrity(context.database);
  expect(audit.ok).toBe(true);
});

test(
  'prevents concurrent bookings from reserving the same assigned seat and rolls back conflicting multi-seat requests',
  { timeout: 15_000 },
  async () => {
    const event = await createAssignedEvent();

    const responses = await contendForEvent(
      context,
      event.id,
      async (queue) => {
        await queue(
          context.api
            .post(`/api/events/${event.id}/book`)
            .auth(context.customerToken, { type: 'bearer' })
            .send({ tickets: 2, seatIds: ['B1', 'B2'] }),
        );
        await queue(
          context.api
            .post(`/api/events/${event.id}/book`)
            .auth(secondCustomerToken, { type: 'bearer' })
            .send({ tickets: 2, seatIds: ['B2', 'B3'] }),
        );
      },
    );

    expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
    const conflict = responses.find((r) => r.status === 409);
    expect(conflict?.body.error.code).toBe('SEAT_UNAVAILABLE');

    // B3 must remain available because the conflicting [B2, B3] transaction rolled back atomically
    const seatMap = await context.api
      .get(`/api/events/${event.id}/seats`)
      .auth(context.customerToken, { type: 'bearer' })
      .expect(200);
    const b3 = seatMap.body.seats.find(
      (s: { seatId: string }) => s.seatId === 'B3',
    );
    expect(b3.available).toBe(true);

    await expectInventory(context, event.id, {
      capacity: 8,
      available: 6,
      confirmed: 2,
      bookings: 1,
    });
  },
);

test('rejects duplicate, mismatched, wrong-event and general-admission seat identifiers without altering inventory', async () => {
  const assignedEvent = await createAssignedEvent();
  const otherAssigned = await createAssignedEvent();
  await context.api
    .put(`/api/events/${otherAssigned.id}/venue`)
    .auth(context.adminToken, { type: 'bearer' })
    .send({
      bookingMode: 'ASSIGNED_SEATING',
      venueType: 'theatre',
      blocks: [
        {
          id: 'box',
          label: 'Royal Box',
          idPrefix: 'BX-',
          rowLabels: ['A'],
          seatsPerRow: 2,
          seatClass: 'vip',
        },
      ],
    })
    .expect(200);

  // Duplicate seat identifier
  await context.api
    .post(`/api/events/${assignedEvent.id}/book`)
    .auth(context.customerToken, { type: 'bearer' })
    .send({ tickets: 2, seatIds: ['A1', 'A1'] })
    .expect(400);

  // Count mismatch
  await context.api
    .post(`/api/events/${assignedEvent.id}/book`)
    .auth(context.customerToken, { type: 'bearer' })
    .send({ tickets: 2, seatIds: ['A1'] })
    .expect(400);

  // Missing seatIds on assigned-seating event
  await context.api
    .post(`/api/events/${assignedEvent.id}/book`)
    .auth(context.customerToken, { type: 'bearer' })
    .send({ tickets: 1 })
    .expect(400);

  // Seat belonging to another event / nonexistent on this event
  await context.api
    .post(`/api/events/${assignedEvent.id}/book`)
    .auth(context.customerToken, { type: 'bearer' })
    .send({ tickets: 2, seatIds: ['A1', 'BX-A1'] })
    .expect(400);

  await expectInventory(context, assignedEvent.id, {
    capacity: 8,
    available: 8,
    confirmed: 0,
    bookings: 0,
  });

  // General admission event rejects fabricated seatIds while continuing quantity bookings
  const gaEvent = await context.createEvent(
    eventInput(randomUUID(), { seatsAvailable: 4 }),
  );
  await context.api
    .post(`/api/events/${gaEvent.id}/book`)
    .auth(context.customerToken, { type: 'bearer' })
    .send({ tickets: 1, seatIds: ['A1'] })
    .expect(400);

  await context.api
    .post(`/api/events/${gaEvent.id}/book`)
    .auth(context.customerToken, { type: 'bearer' })
    .send({ tickets: 2 })
    .expect(201);
});

test('releases exact assigned seats upon cancellation and blocks layout changes while confirmed bookings exist', async () => {
  const event = await createAssignedEvent();

  const first = await context.api
    .post(`/api/events/${event.id}/book`)
    .auth(context.customerToken, { type: 'bearer' })
    .send({ tickets: 2, seatIds: ['A4', 'B4'] })
    .expect(201);

  // Block layout reconfiguration while confirmed bookings exist
  const blockedLayout = await context.api
    .put(`/api/events/${event.id}/venue`)
    .auth(context.adminToken, { type: 'bearer' })
    .send({
      ...sampleAssignedLayout,
      blocks: [
        {
          id: 'centre',
          label: 'Shrunk',
          rowLabels: ['A'],
          seatsPerRow: 2,
          seatClass: 'classic',
        },
      ],
    })
    .expect(409);
  expect(blockedLayout.body.error.code).toBe('EVENT_HAS_ACTIVE_BOOKINGS');

  // Cancel booking -> releases A4 and B4 back to availability
  const cancelled = await context.api
    .post(`/api/bookings/${first.body.booking.id}/cancel`)
    .auth(context.customerToken, { type: 'bearer' })
    .send({})
    .expect(200);
  expect(cancelled.body.booking.status).toBe('CANCELLED');
  expect(cancelled.body.booking.seatIds).toEqual(['A4', 'B4']);

  // Second customer can now reserve A4 and B4
  const rebooked = await context.api
    .post(`/api/events/${event.id}/book`)
    .auth(secondCustomerToken, { type: 'bearer' })
    .send({ tickets: 2, seatIds: ['A4', 'B4'] })
    .expect(201);
  expect(rebooked.body.booking.seatIds).toEqual(['A4', 'B4']);

  const audit = await auditBookingIntegrity(context.database);
  expect(audit.ok).toBe(true);
});
