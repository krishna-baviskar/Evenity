import type {
  BookingDetails,
  BookingEventDetails,
  BookingLifecycleDetails,
} from '@evenity/contracts';

import type { Booking, Event } from '../generated/prisma/client.ts';

type BookingDetailsRecord = Pick<
  Booking,
  | 'id'
  | 'eventId'
  | 'ticketQuantity'
  | 'unitPriceMinor'
  | 'totalPriceMinor'
  | 'currency'
  | 'bookedAt'
  | 'status'
>;

export function toBookingDetails(
  booking: BookingDetailsRecord,
  seatIds?: readonly string[],
): BookingDetails {
  return {
    id: booking.id,
    eventId: booking.eventId,
    tickets: booking.ticketQuantity,
    unitPriceMinor: booking.unitPriceMinor,
    totalPriceMinor: booking.totalPriceMinor.toString(),
    currency: booking.currency,
    bookedAt: booking.bookedAt.toISOString(),
    status: booking.status,
    ...(seatIds && seatIds.length > 0 ? { seatIds: [...seatIds] } : {}),
  };
}

export function toBookingLifecycleDetails(
  booking: BookingDetailsRecord & Pick<Booking, 'cancelledAt'>,
  seatIds?: readonly string[],
): BookingLifecycleDetails {
  return {
    ...toBookingDetails(booking, seatIds),
    cancelledAt: booking.cancelledAt?.toISOString() ?? null,
  };
}

export function toBookingEventDetails(
  event: Pick<Event, 'eventCode' | 'name' | 'venue' | 'category' | 'dateTime'>,
): BookingEventDetails {
  return {
    eventCode: event.eventCode,
    name: event.name,
    venue: event.venue,
    category: event.category,
    dateTime: event.dateTime.toISOString(),
  };
}
