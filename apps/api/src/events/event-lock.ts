import type {
  BookingMode,
  Prisma,
  PrismaClient,
} from '../generated/prisma/client.ts';
import { EventNotFound } from './errors.ts';

export interface LockedEvent {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: Date;
  ticketPriceMinor: number;
  seatsAvailable: number;
  totalCapacity: number;
  bookingMode: BookingMode;
  deletedAt: Date | null;
}

export function withActiveEvent<T>(
  database: PrismaClient,
  id: string,
  operation: (
    transaction: Prisma.TransactionClient,
    event: LockedEvent,
  ) => Promise<T>,
): Promise<T> {
  return withEventTransaction(database, async (transaction) => {
    const event = await lockEvent(transaction, id);
    if (!event) throw new EventNotFound();
    return operation(transaction, event);
  });
}

export function withEventTransaction<T>(
  database: PrismaClient,
  operation: (transaction: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return database.$transaction(
    async (transaction) => {
      await transaction.$executeRaw`SET LOCAL lock_timeout = '5s'`;
      return operation(transaction);
    },
    { isolationLevel: 'ReadCommitted', timeout: 10_000 },
  );
}

export async function lockEvent(
  transaction: Prisma.TransactionClient,
  id: string,
  { includeDeleted = false }: { includeDeleted?: boolean } = {},
) {
  const [event] = await transaction.$queryRaw<LockedEvent[]>`
    SELECT "code" AS "eventCode", "name", "venue", "category",
           "starts_at" AS "dateTime", "ticket_price_minor" AS "ticketPriceMinor",
           "available_seats" AS "seatsAvailable", "total_capacity" AS "totalCapacity",
           "booking_mode" AS "bookingMode",
           "deleted_at" AS "deletedAt"
    FROM "events"
    WHERE "id" = ${id}::uuid AND (${includeDeleted} OR "deleted_at" IS NULL)
    FOR UPDATE
  `;
  return event;
}
