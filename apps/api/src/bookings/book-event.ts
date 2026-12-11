import type { BookingResponse } from '@evenity/contracts';

import type { Clock } from '../auth/tokens.ts';
import { withActiveEvent } from '../events/event-lock.ts';
import type { PrismaClient } from '../generated/prisma/client.ts';
import { reserveBooking } from './booking-repository.ts';
import { toBookingDetails } from './booking-view.ts';
import { EventAlreadyStarted, InsufficientSeats } from './errors.ts';

export async function bookEvent(
  database: PrismaClient,
  eventId: string,
  userId: string,
  tickets: number,
  clock: Clock,
): Promise<BookingResponse> {
  const { booking, event } = await withActiveEvent(
    database,
    eventId,
    async (transaction, event) => {
      const bookedAt = clock();
      if (event.dateTime <= bookedAt) throw new EventAlreadyStarted();
      if (tickets > event.seatsAvailable) throw new InsufficientSeats();

      const unitPriceMinor = event.ticketPriceMinor;
      const booking = await reserveBooking(transaction, {
        eventId,
        userId,
        ticketQuantity: tickets,
        unitPriceMinor,
        totalPriceMinor: BigInt(unitPriceMinor) * BigInt(tickets),
        bookedAt,
      });
      return { booking, event };
    },
  );

  return {
    booking: toBookingDetails(booking),
    event: {
      name: event.name,
      venue: event.venue,
      dateTime: event.dateTime.toISOString(),
    },
  };
}
