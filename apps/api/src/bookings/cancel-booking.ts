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
import { cancelCommercialOrderOnBookingCancel } from '../commerce/checkout-payments.ts';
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
  const { booking, event, seatIds } = await withEventTransaction(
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
      const releasedBooking = await releaseBooking(
        transaction,
        ownedBooking,
        locked.ticketQuantity,
        cancelledAt,
      );

      if (
        event.bookingMode === 'ASSIGNED_SEATING' ||
        releasedBooking.bookingSeats.length > 0
      ) {
        const releasedSeats = await transaction.eventSeat.updateMany({
          where: { eventId, activeBookingId: id },
          data: { activeBookingId: null },
        });
        if (
          event.bookingMode === 'ASSIGNED_SEATING' &&
          releasedSeats.count !== locked.ticketQuantity
        ) {
          throw new Error(
            'Assigned seat inventory does not match released booking quantity.',
          );
        }
      }

      await cancelCommercialOrderOnBookingCancel(transaction, id, cancelledAt);

      const { bookingSeats, ...booking } = releasedBooking;
      return {
        booking,
        event,
        seatIds: bookingSeats.map((row) => row.seatId),
      };
    },
  );

  return {
    booking: toBookingLifecycleDetails(booking, seatIds),
    event: toBookingEventDetails(event),
  };
}
