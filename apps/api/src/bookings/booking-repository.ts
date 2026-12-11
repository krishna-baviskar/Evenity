import type { Prisma } from '../generated/prisma/client.ts';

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
  });
}
