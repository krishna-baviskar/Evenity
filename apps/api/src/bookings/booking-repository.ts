import type {
  Booking,
  Prisma,
  PrismaClient,
} from '../generated/prisma/client.ts';

const bookingDetailsSelect = {
  id: true,
  eventId: true,
  ticketQuantity: true,
  unitPriceMinor: true,
  totalPriceMinor: true,
  currency: true,
  bookedAt: true,
  status: true,
  cancelledAt: true,
} satisfies Prisma.BookingSelect;

const bookingEventSelect = {
  eventCode: true,
  name: true,
  venue: true,
  category: true,
  dateTime: true,
} satisfies Prisma.EventSelect;

export function findPersonalBookings(database: PrismaClient, userId: string) {
  return database.booking.findMany({
    where: { userId },
    orderBy: [{ bookedAt: 'desc' }, { id: 'asc' }],
    select: {
      ...bookingDetailsSelect,
      event: { select: bookingEventSelect },
      bookingSeats: {
        orderBy: { sortOrder: 'asc' },
        select: { seatId: true },
      },
    },
  });
}

export function findOwnedBookingEvent(
  transaction: Prisma.TransactionClient,
  id: string,
  userId: string,
) {
  return transaction.booking.findUnique({
    where: { id, userId },
    select: { eventId: true },
  });
}

type OwnedBooking = { id: string; eventId: string; userId: string };

export async function lockOwnedBooking(
  transaction: Prisma.TransactionClient,
  { id, eventId, userId }: OwnedBooking,
) {
  const [booking] = await transaction.$queryRaw<
    Pick<Booking, 'ticketQuantity' | 'status'>[]
  >`
    SELECT "ticket_quantity" AS "ticketQuantity", "status"
    FROM "bookings"
    WHERE "id" = ${id}::uuid AND "event_id" = ${eventId}::uuid
      AND "user_id" = ${userId}::uuid
    FOR UPDATE
  `;
  return booking;
}

export async function sumConfirmedTickets(
  transaction: Prisma.TransactionClient,
  eventId: string,
) {
  const { _sum } = await transaction.booking.aggregate({
    where: { eventId, status: 'CONFIRMED' },
    _sum: { ticketQuantity: true },
  });
  return _sum.ticketQuantity;
}

export async function releaseBooking(
  transaction: Prisma.TransactionClient,
  ownedBooking: OwnedBooking,
  ticketQuantity: number,
  cancelledAt: Date,
) {
  const booking = await transaction.booking.update({
    where: { ...ownedBooking, status: 'CONFIRMED' },
    data: { status: 'CANCELLED', cancelledAt },
    select: {
      ...bookingDetailsSelect,
      bookingSeats: {
        orderBy: { sortOrder: 'asc' },
        select: { seatId: true },
      },
    },
  });
  await transaction.event.update({
    where: { id: ownedBooking.eventId },
    data: { seatsAvailable: { increment: ticketQuantity } },
    select: { id: true },
  });
  return booking;
}

type NewBooking = Pick<
  Prisma.BookingUncheckedCreateInput,
  | 'eventId'
  | 'userId'
  | 'ticketQuantity'
  | 'unitPriceMinor'
  | 'totalPriceMinor'
  | 'bookedAt'
>;

export async function reserveBooking(
  transaction: Prisma.TransactionClient,
  input: NewBooking,
) {
  await transaction.event.update({
    where: { id: input.eventId },
    data: { seatsAvailable: { decrement: input.ticketQuantity } },
    select: { id: true },
  });
  return transaction.booking.create({
    data: { ...input, currency: 'INR', status: 'CONFIRMED' },
    select: bookingDetailsSelect,
  });
}

export interface LockedSeatRow {
  id: string;
  seatId: string;
  activeBookingId: string | null;
}

export function lockRequestedEventSeats(
  transaction: Prisma.TransactionClient,
  eventId: string,
  seatIds: readonly string[],
) {
  return transaction.$queryRaw<LockedSeatRow[]>`
    SELECT "id", "seat_id" AS "seatId", "active_booking_id" AS "activeBookingId"
    FROM "event_seats"
    WHERE "event_id" = ${eventId}::uuid
      AND "seat_id" = ANY(${[...seatIds]}::text[])
    ORDER BY "seat_id" ASC
    FOR UPDATE
  `;
}
