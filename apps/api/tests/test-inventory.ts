import { expect } from 'vitest';

import type { EventTestContext } from './test-events.ts';

export async function expectInventory(
  context: EventTestContext,
  eventId: string,
  expected: {
    capacity: number;
    available: number;
    confirmed: number;
    bookings: number;
  },
) {
  const event = await context.database.event.findUniqueOrThrow({
    where: { id: eventId },
    include: { bookings: { where: { status: 'CONFIRMED' } } },
  });
  const confirmed = event.bookings.reduce(
    (seats, booking) => seats + booking.ticketQuantity,
    0,
  );

  expect(event.totalCapacity).toBe(expected.capacity);
  expect(event.seatsAvailable).toBe(expected.available);
  expect(confirmed).toBe(expected.confirmed);
  expect(event.bookings).toHaveLength(expected.bookings);
  expect(event.totalCapacity).toBe(event.seatsAvailable + confirmed);
  return event;
}
