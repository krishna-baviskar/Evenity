import type { Prisma, PrismaClient } from '../generated/prisma/client.ts';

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
    select: { ...bookingDetailsSelect, event: { select: bookingEventSelect } },
  });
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
