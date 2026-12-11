import type { Prisma, PrismaClient } from '../generated/prisma/client.ts';
import { EventNotFound } from './errors.ts';

interface LockedEvent {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: Date;
  ticketPriceMinor: number;
  seatsAvailable: number;
  totalCapacity: number;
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
    const event = await lockActiveEvent(transaction, id);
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

export async function lockActiveEvent(
  transaction: Prisma.TransactionClient,
  id: string,
) {
  const [event] = await transaction.$queryRaw<LockedEvent[]>`
    SELECT "code" AS "eventCode", "name", "venue", "category",
           "starts_at" AS "dateTime", "ticket_price_minor" AS "ticketPriceMinor",
           "available_seats" AS "seatsAvailable", "total_capacity" AS "totalCapacity"
    FROM "events"
    WHERE "id" = ${id}::uuid AND "deleted_at" IS NULL
    FOR UPDATE
  `;
  return event;
}
