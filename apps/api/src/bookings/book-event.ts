import type { BookingResponse } from '@evenity/contracts';

import type { Clock } from '../auth/tokens.ts';
import { withActiveEvent } from '../events/event-lock.ts';
import type { PrismaClient } from '../generated/prisma/client.ts';
import { InvalidRequest } from '../http/errors.ts';
import {
  lockRequestedEventSeats,
  reserveBooking,
} from './booking-repository.ts';
import { toBookingDetails } from './booking-view.ts';
import { issueTicketsForBooking } from '../commerce/ticket-tokens.ts';
import {
  EventAlreadyStarted,
  InsufficientSeats,
  SeatUnavailable,
} from './errors.ts';
import { countActiveHeldTickets, expireStaleHolds } from './holds.ts';

const FALLBACK_TICKET_KEY = new Uint8Array(32).fill(11);

export async function bookEvent(
  database: PrismaClient,
  eventId: string,
  userId: string,
  tickets: number,
  clock: Clock,
  seatIds?: readonly string[],
  ticketSigningKey: Uint8Array = FALLBACK_TICKET_KEY,
): Promise<BookingResponse> {
  const { booking, event, reservedSeatIds } = await withActiveEvent(
    database,
    eventId,
    async (transaction, event) => {
      const bookedAt = clock();
      if (event.dateTime <= bookedAt) throw new EventAlreadyStarted();

      await expireStaleHolds(transaction, eventId, bookedAt);
      const heldByOthers = await countActiveHeldTickets(
        transaction,
        eventId,
        bookedAt,
        userId,
      );

      if (event.bookingMode === 'GENERAL_ADMISSION') {
        if (seatIds !== undefined) {
          throw new InvalidRequest(
            'General admission events do not accept assigned seat identifiers.',
          );
        }
        if (tickets > event.seatsAvailable - heldByOthers) {
          throw new InsufficientSeats();
        }

        const unitPriceMinor = event.ticketPriceMinor;
        const booking = await reserveBooking(transaction, {
          eventId,
          userId,
          ticketQuantity: tickets,
          unitPriceMinor,
          totalPriceMinor: BigInt(unitPriceMinor) * BigInt(tickets),
          bookedAt,
        });
        await issueTicketsForBooking(transaction, ticketSigningKey, {
          bookingId: booking.id,
          eventId,
          userId,
          createdAt: bookedAt,
          seats:
            tickets <= 20
              ? Array.from({ length: tickets }, () => ({
                  seatId: null,
                  seatClass: 'general',
                  priceMinor: unitPriceMinor,
                }))
              : [
                  {
                    seatId: null,
                    seatClass: `general-group:${tickets}`,
                    priceMinor: unitPriceMinor,
                  },
                ],
        });
        return { booking, event, reservedSeatIds: undefined };
      }

      if (!seatIds || seatIds.length !== tickets) {
        throw new InvalidRequest(
          'Provide assigned seat identifiers matching the ticket quantity.',
        );
      }
      if (new Set(seatIds).size !== seatIds.length) {
        throw new InvalidRequest(
          'Seat identifiers must be unique within a booking request.',
        );
      }
      if (tickets > event.seatsAvailable) throw new InsufficientSeats();

      const lockedSeats = await lockRequestedEventSeats(
        transaction,
        eventId,
        seatIds,
      );
      if (lockedSeats.length !== seatIds.length) {
        throw new InvalidRequest(
          'One or more seat identifiers do not belong to this event.',
        );
      }
      if (lockedSeats.some((seat) => seat.activeBookingId !== null)) {
        throw new SeatUnavailable();
      }
      const heldSeat = await transaction.seatHoldItem.findFirst({
        where: {
          eventSeatId: { in: lockedSeats.map((s) => s.id) },
          hold: {
            status: 'ACTIVE',
            expiresAt: { gt: bookedAt },
            userId: { not: userId },
          },
        },
        select: { holdId: true },
      });
      if (heldSeat) {
        throw new SeatUnavailable();
      }

      const seatByCode = new Map(
        lockedSeats.map((row) => [row.seatId, row.id]),
      );
      const unitPriceMinor = event.ticketPriceMinor;
      const booking = await reserveBooking(transaction, {
        eventId,
        userId,
        ticketQuantity: tickets,
        unitPriceMinor,
        totalPriceMinor: BigInt(unitPriceMinor) * BigInt(tickets),
        bookedAt,
      });

      const claimed = await transaction.eventSeat.updateMany({
        where: {
          eventId,
          seatId: { in: [...seatIds] },
          activeBookingId: null,
        },
        data: { activeBookingId: booking.id },
      });
      if (claimed.count !== tickets) {
        throw new SeatUnavailable();
      }

      await transaction.bookingSeat.createMany({
        data: seatIds.map((seatId, index) => ({
          bookingId: booking.id,
          eventSeatId: seatByCode.get(seatId)!,
          seatId,
          sortOrder: index,
        })),
      });

      await transaction.seatHold.updateMany({
        where: {
          eventId,
          userId,
          status: 'ACTIVE',
          items: {
            some: { eventSeatId: { in: lockedSeats.map((s) => s.id) } },
          },
        },
        data: { status: 'CONSUMED', updatedAt: bookedAt },
      });

      await issueTicketsForBooking(transaction, ticketSigningKey, {
        bookingId: booking.id,
        eventId,
        userId,
        createdAt: bookedAt,
        seats: seatIds.map((code) => ({
          seatId: code,
          seatClass: 'assigned',
          priceMinor: unitPriceMinor,
        })),
      });

      return { booking, event, reservedSeatIds: [...seatIds] };
    },
  );

  return {
    booking: toBookingDetails(booking, reservedSeatIds),
    event: {
      name: event.name,
      venue: event.venue,
      dateTime: event.dateTime.toISOString(),
    },
  };
}
