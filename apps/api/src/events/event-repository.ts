import type { EventDetails } from '@evenity/contracts';

import type { Event } from '../generated/prisma/client.ts';
import type { PrismaClient } from '../generated/prisma/client.ts';
import type { EventCreation } from './event-input.ts';

function toEventDetails({
  deletedAt: _deletedAt,
  ...event
}: Event): EventDetails {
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
  });
  return toEventDetails(event);
}
