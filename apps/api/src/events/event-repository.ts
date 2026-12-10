import type { EventDetails } from '@evenity/contracts';
import { z } from 'zod';

import { Prisma, type PrismaClient } from '../generated/prisma/client.ts';
import { EventCodeConflict } from './errors.ts';
import type { EventCreation } from './event-input.ts';

const eventCodeConstraint = z.object({
  driverAdapterError: z.object({
    cause: z.object({
      constraint: z.object({ index: z.literal('events_code_key') }),
    }),
  }),
});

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
  const event = await database.event
    .create({
      data: { ...input, totalCapacity: input.seatsAvailable },
      select: eventFields,
    })
    .catch(translateEventCodeConflict);
  return toEventDetails(event);
}

export async function findUpcomingEvents(
  database: PrismaClient,
  now: Date,
): Promise<EventDetails[]> {
  const events = await database.event.findMany({
    where: { deletedAt: null, dateTime: { gt: now } },
    orderBy: [{ dateTime: 'asc' }, { id: 'asc' }],
    select: eventFields,
  });
  return events.map(toEventDetails);
}

function translateEventCodeConflict(error: unknown): never {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002' &&
    eventCodeConstraint.safeParse(error.meta).success
  ) {
    throw new EventCodeConflict();
  }
  throw error;
}
