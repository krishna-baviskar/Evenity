import type { BookingCancellationResponse } from '@evenity/contracts';

import type { Clock } from '../auth/tokens.ts';
import { lockEvent, withEventTransaction } from '../events/event-lock.ts';
import type { PrismaClient } from '../generated/prisma/client.ts';
import {
  findOwnedBookingEvent,
  lockOwnedBooking,
  releaseBooking,
  sumConfirmedTickets,
} from './booking-repository.ts';
import {
  toBookingEventDetails,
  toBookingLifecycleDetails,
} from './booking-view.ts';
import {
  BookingAlreadyCancelled,
  BookingCancellationNotAllowed,
  BookingNotFound,
  EventAlreadyStarted,
} from './errors.ts';

export async function cancelBooking(
  database: PrismaClient,
  id: string,
  userId: string,
  clock: Clock,
): Promise<BookingCancellationResponse> {
  const { booking, event } = await withEventTransaction(
    database,
    async (transaction) => {
      const reference = await findOwnedBookingEvent(transaction, id, userId);
      if (!reference) throw new BookingNotFound();

      const { eventId } = reference;
      const event = await lockEvent(transaction, eventId, {
        includeDeleted: true,
      });
      if (!event) throw new BookingNotFound();

      const ownedBooking = { id, userId, eventId };
      const locked = await lockOwnedBooking(transaction, ownedBooking);
      if (!locked) throw new BookingNotFound();
      if (locked.status === 'CANCELLED') throw new BookingAlreadyCancelled();
      if (event.deletedAt) throw new BookingCancellationNotAllowed();

      const cancelledAt = clock();
      if (event.dateTime <= cancelledAt) throw new EventAlreadyStarted();
      const confirmedTickets = await sumConfirmedTickets(transaction, eventId);
      if (confirmedTickets !== event.totalCapacity - event.seatsAvailable) {
        throw new Error('Event inventory does not match confirmed bookings.');
      }
      const booking = await releaseBooking(
        transaction,
        ownedBooking,
        locked.ticketQuantity,
        cancelledAt,
      );
      return { booking, event };
    },
  );

  return {
    booking: toBookingLifecycleDetails(booking),
    event: toBookingEventDetails(event),
  };
}
