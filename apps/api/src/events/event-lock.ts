import type { Prisma, PrismaClient } from '../generated/prisma/client.ts';
import { EventNotFound } from './errors.ts';

interface LockedEvent {
  name: string;
  venue: string;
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
  return database.$transaction(
    async (transaction) => {
      await transaction.$executeRaw`SET LOCAL lock_timeout = '5s'`;
      const [event] = await transaction.$queryRaw<LockedEvent[]>`
        SELECT "name", "venue", "starts_at" AS "dateTime",
               "ticket_price_minor" AS "ticketPriceMinor",
               "available_seats" AS "seatsAvailable",
               "total_capacity" AS "totalCapacity"
        FROM "events"
        WHERE "id" = ${id}::uuid AND "deleted_at" IS NULL
        FOR UPDATE
      `;
      if (!event) throw new EventNotFound();
      return operation(transaction, event);
    },
    { isolationLevel: 'ReadCommitted', timeout: 10_000 },
  );
}
