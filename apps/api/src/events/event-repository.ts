import type { EventDetails } from '@evenity/contracts';

import type { Prisma, PrismaClient } from '../generated/prisma/client.ts';
import type { EventCreation } from './event-input.ts';

const eventFields = {
  id: true,
  eventCode: true,
  name: true,
  venue: true,
  category: true,
  dateTime: true,
  ticketPriceMinor: true,
  seatsAvailable: true,
  totalCapacity: true,
  createdAt: true,
  updatedAt: true,
} as const satisfies Prisma.EventSelect;

function toEventDetails(
  event: Prisma.EventGetPayload<{ select: typeof eventFields }>,
): EventDetails {
  return {
    ...event,
    dateTime: event.dateTime.toISOString(),
    createdAt: event.createdAt.toISOString(),
    updatedAt: event.updatedAt.toISOString(),
  };
}

export async function createEvent(
  database: PrismaClient,
  input: EventCreation,
): Promise<EventDetails> {
  const event = await database.event.create({
    data: { ...input, totalCapacity: input.seatsAvailable },
    select: eventFields,
  });
  return toEventDetails(event);
}
