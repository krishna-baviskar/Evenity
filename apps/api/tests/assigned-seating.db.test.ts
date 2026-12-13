import { randomUUID } from 'node:crypto';
import { createEventSchema } from '../src/events/event-input.ts';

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

test('rejects duplicate, mismatched, wrong-event seat identifiers without altering inventory', async () => {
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
});

test('creates real seats without a custom map and reserves L11 only once', async () => {
  const screening = await context.createEvent(
    eventInput(randomUUID(), { category: 'cinema', seatsAvailable: 180 }),
  );
  expect(screening.bookingMode).toBe('ASSIGNED_SEATING');
  const book = (token: string) =>
    context.api
      .post('/api/events/' + screening.id + '/book')
      .auth(token, { type: 'bearer' })
      .send({ tickets: 1, seatIds: ['L11'] });
  await book(context.customerToken).expect(201);
  await book(secondCustomerToken).expect(409);
  await expectInventory(context, screening.id, {
    capacity: 180,
    available: 179,
    confirmed: 1,
    bookings: 1,
  });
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

test('converts existing tickets once and preserves capacity and cancellation', async () => {
  const { convertInventory } =
    await import('../src/events/convert-inventory.ts');
  const event = await context.database.event.create({
    data: {
      ...createEventSchema.parse(
        eventInput(randomUUID(), { seatsAvailable: 5 }),
      ),
      totalCapacity: 5,
    },
  });
  const booked = await context.api
    .post('/api/events/' + event.id + '/book')
    .auth(context.customerToken, { type: 'bearer' })
    .send({ tickets: 2 })
    .expect(201);
  const connection = await context.connect();
  try {
    expect(await convertInventory(connection)).toEqual({
      events: 1,
      seats: 5,
      sold: 2,
    });
    expect(await convertInventory(connection)).toEqual({
      events: 0,
      seats: 0,
      sold: 0,
    });
    const seats = await context.database.eventSeat.findMany({
      where: { eventId: event.id, activeBookingId: booked.body.booking.id },
    });
    expect(seats).toHaveLength(2);
    const tickets = await context.database.issuedTicket.findMany({
      where: { eventId: event.id },
    });
    expect(tickets.map((t) => t.seatId).sort()).toEqual(
      seats.map((s) => s.seatId).sort(),
    );
  } finally {
    await connection.end();
  }
  await context.api
    .post('/api/bookings/' + booked.body.booking.id + '/cancel')
    .auth(context.customerToken, { type: 'bearer' })
    .send({})
    .expect(200);
  expect(
    await context.database.eventSeat.count({
      where: { eventId: event.id, activeBookingId: null },
    }),
  ).toBe(5);
});
