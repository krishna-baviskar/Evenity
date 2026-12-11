import type { BookingCancellationResponse } from '@evenity/contracts';

import type { Clock } from '../auth/tokens.ts';
import { lockActiveEvent, withEventTransaction } from '../events/event-lock.ts';
import type { PrismaClient } from '../generated/prisma/client.ts';
import {
  findOwnedBookingEvent,
  lockConfirmedBooking,
  releaseBooking,
} from './booking-repository.ts';
import {
  toBookingEventDetails,
  toBookingLifecycleDetails,
} from './booking-view.ts';
import { BookingNotFound } from './errors.ts';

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
      const event = await lockActiveEvent(transaction, eventId);
      if (!event) throw new BookingNotFound();

      const ownedBooking = { id, userId, eventId };
      const locked = await lockConfirmedBooking(transaction, ownedBooking);
      if (!locked) throw new BookingNotFound();

      const cancelledAt = clock();
      if (locked.ticketQuantity > event.totalCapacity - event.seatsAvailable) {
        throw new Error('Cancellation would exceed event capacity.');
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
