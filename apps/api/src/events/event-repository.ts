import { citySpellings } from '@evenity/contracts/cities';
import type { EventDetails } from '@evenity/contracts';
import { z } from 'zod';

import { Prisma, type PrismaClient } from '../generated/prisma/client.ts';
import {
  EventCodeConflict,
  EventHasActiveBookings,
  EventNotFound,
  InventoryLimitExceeded,
} from './errors.ts';
import {
  maxEventInteger,
  type EventCreation,
  type EventSearch,
  type EventUpdate,
} from './event-input.ts';
import { withActiveEvent } from './event-lock.ts';
import {
  materializeSeats,
  replaceVenueSeats,
  type VenueConfiguration,
} from './venue-seating.ts';
import { InvalidRequest } from '../http/errors.ts';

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
  city: true,
  language: true,
  genre: true,
  performer: true,
  synopsis: true,
  name: true,
  venue: true,
  category: true,
  dateTime: true,
  ticketPriceMinor: true,
  seatsAvailable: true,
  totalCapacity: true,
  bookingMode: true,
  publicationStatus: true,
  seriesId: true,
  venueId: true,
  hallId: true,
  durationMinutes: true,
  classPrices: true,
  posterUrl: true,
  bannerUrl: true,
  trailerUrl: true,
  ageGuidance: true,
  organizer: true,
  cancellationPolicy: true,
  createdAt: true,
  updatedAt: true,
} as const satisfies Prisma.EventSelect;

function toEventDetails(
  event: Prisma.EventGetPayload<{ select: typeof eventFields }>,
): EventDetails {
  const {
    bookingMode,
    publicationStatus,
    seriesId,
    venueId,
    hallId,
    durationMinutes,
    classPrices,
    posterUrl,
    bannerUrl,
    trailerUrl,
    ageGuidance,
    organizer,
    cancellationPolicy,
    city,
    language,
    genre,
    performer,
    synopsis,
    ...base
  } = event;
  return {
    ...base,
    ...(city && { city }),
    ...(language && { language }),
    ...(genre && { genre }),
    ...(performer && { performer }),
    ...(synopsis && { synopsis }),
    ...(seriesId && { seriesId }),
    ...(venueId && { venueId }),
    ...(hallId && { hallId }),
    ...(durationMinutes !== null && { durationMinutes }),
    ...(classPrices &&
      typeof classPrices === 'object' &&
      !Array.isArray(classPrices) && {
        classPrices: classPrices as Record<string, number>,
      }),
    ...(posterUrl && { posterUrl }),
    ...(bannerUrl && { bannerUrl }),
    ...(trailerUrl && { trailerUrl }),
    ...(ageGuidance && { ageGuidance }),
    ...(organizer && { organizer }),
    ...(cancellationPolicy && { cancellationPolicy }),
    ...(publicationStatus !== 'PUBLISHED' && { publicationStatus }),
    dateTime: event.dateTime.toISOString(),
    createdAt: event.createdAt.toISOString(),
    updatedAt: event.updatedAt.toISOString(),
    ...(bookingMode === 'ASSIGNED_SEATING' ? { bookingMode } : {}),
  };
}

export async function createEvent(
  database: PrismaClient,
  input: EventCreation,
  venue?: VenueConfiguration,
): Promise<EventDetails> {
  const seats =
    venue?.bookingMode === 'ASSIGNED_SEATING'
      ? materializeSeats(venue.blocks ?? [])
      : undefined;
  if (seats && seats.length !== input.seatsAvailable)
    throw new InvalidRequest(
      'Capacity must match the number of assigned seats.',
    );

  const event = await database.event
    .create({
      data: {
        ...input,
        totalCapacity: input.seatsAvailable,
        ...(venue && {
          bookingMode: venue.bookingMode,
          venueLayout: venue as Prisma.InputJsonObject,
        }),
        ...(seats && { eventSeats: { createMany: { data: seats } } }),
      },
      select: eventFields,
    })
    .catch(translateEventCodeConflict);
  return toEventDetails(event);
}

export async function findUpcomingEvents(
  database: PrismaClient,
  now: Date,
  filters: EventSearch,
  userId: string,
  favouritesOnly = false,
): Promise<EventDetails[]> {
  const dateTime: Prisma.DateTimeFilter<'Event'> = { gt: now };
  if (filters.startDate) dateTime.gte = filters.startDate;
  if (filters.endDate) dateTime.lt = filters.endDate;

  const ticketPriceMinor: Prisma.IntFilter<'Event'> = {};
  if (filters.minPrice !== undefined) ticketPriceMinor.gte = filters.minPrice;
  if (filters.maxPrice !== undefined) ticketPriceMinor.lte = filters.maxPrice;

  const where: Prisma.EventWhereInput = {
    deletedAt: null,
    publicationStatus: 'PUBLISHED',
    dateTime,
    ticketPriceMinor,
  };
  if (filters.availability)
    where.seatsAvailable = filters.availability === 'available' ? { gt: 0 } : 0;
  if (filters.bookingMode) where.bookingMode = filters.bookingMode;
  if (filters.city) {
    const names = citySpellings(filters.city);
    where.AND = [
      {
        OR: [
          { city: { in: names, mode: 'insensitive' } },
          ...names.map((name) => ({
            city: null,
            venue: {
              endsWith: ', ' + literalSubstring(name).contains,
              mode: 'insensitive' as const,
            },
          })),
        ],
      },
    ];
  }
  for (const key of ['genre', 'language'] as const) {
    if (filters[key])
      where[key] = { equals: filters[key], mode: 'insensitive' };
  }
  if (filters.performer) where.performer = literalSubstring(filters.performer);
  if (filters.eventCode) where.eventCode = filters.eventCode;
  if (filters.name !== undefined) where.name = literalSubstring(filters.name);
  if (filters.venue !== undefined)
    where.venue = literalSubstring(filters.venue);
  if (filters.category !== undefined) where.category = filters.category;

  const orderBy: Prisma.EventOrderByWithRelationInput[] = [];
  if (filters.sort === 'recent') orderBy.push({ createdAt: 'desc' });
  if (filters.sort === 'price-asc') orderBy.push({ ticketPriceMinor: 'asc' });
  if (filters.sort === 'price-desc') orderBy.push({ ticketPriceMinor: 'desc' });
  orderBy.push({ dateTime: 'asc' }, { id: 'asc' });
  if (filters.q) {
    const contains = literalSubstring(filters.q);
    where.OR = [
      'name',
      'eventCode',
      'category',
      'venue',
      'city',
      'language',
      'genre',
      'performer',
      'organizer',
      'synopsis',
    ].map((key) => ({ [key]: contains }));
    where.OR.push({
      city: { in: citySpellings(filters.q), mode: 'insensitive' },
    });
  }
  if (favouritesOnly) where.favourites = { some: { userId } };
  const select = {
    ...eventFields,
    _count: { select: { favourites: { where: { userId } } } },
  } as const;
  async function suggestions(term: string, limit: number) {
    const contains = literalSubstring(term);
    const exact = { equals: term, mode: 'insensitive' as const };
    const tiers: Prisma.EventWhereInput[] = [
      { eventCode: exact },
      { name: exact },
      { name: { startsWith: contains.contains, mode: 'insensitive' } },
      { name: contains },
      { performer: contains },
      { venue: contains },
      {},
    ];
    const rows: Prisma.EventGetPayload<{ select: typeof select }>[] = [];
    for (const tier of tiers) {
      const found = await database.event.findMany({
        where: {
          AND: [where, tier, { id: { notIn: rows.map((row) => row.id) } }],
        },
        take: limit - rows.length,
        orderBy,
        select,
      });
      rows.push(...found);
      if (rows.length === limit) break;
    }
    return rows;
  }
  const events = filters.q
    ? await suggestions(filters.q, filters.limit ?? 12)
    : await database.event.findMany({
        where,
        orderBy,
        select,
        ...(filters.limit && { take: filters.limit }),
      });
  return events.map(({ _count, ...event }) => ({
    ...toEventDetails(event),
    ...(_count.favourites > 0 && { favourite: true }),
  }));
}

export async function findPublicUpcomingEvents(
  database: PrismaClient,
  now: Date,
  filters: EventSearch = {},
): Promise<EventDetails[]> {
  const dateTime: Prisma.DateTimeFilter<'Event'> = { gt: now };
  if (filters.startDate) dateTime.gte = filters.startDate;
  if (filters.endDate) dateTime.lt = filters.endDate;

  const ticketPriceMinor: Prisma.IntFilter<'Event'> = {};
  if (filters.minPrice !== undefined) ticketPriceMinor.gte = filters.minPrice;
  if (filters.maxPrice !== undefined) ticketPriceMinor.lte = filters.maxPrice;

  const where: Prisma.EventWhereInput = {
    deletedAt: null,
    publicationStatus: 'PUBLISHED',
    dateTime,
    ticketPriceMinor,
  };
  if (filters.availability)
    where.seatsAvailable = filters.availability === 'available' ? { gt: 0 } : 0;
  if (filters.bookingMode) where.bookingMode = filters.bookingMode;
  if (filters.city) {
    const names = citySpellings(filters.city);
    where.AND = [
      {
        OR: [
          { city: { in: names, mode: 'insensitive' } },
          ...names.map((name) => ({
            city: null,
            venue: {
              endsWith: ', ' + literalSubstring(name).contains,
              mode: 'insensitive' as const,
            },
          })),
        ],
      },
    ];
  }
  for (const key of ['genre', 'language'] as const) {
    if (filters[key])
      where[key] = { equals: filters[key], mode: 'insensitive' };
  }
  if (filters.performer) where.performer = literalSubstring(filters.performer);
  if (filters.eventCode) where.eventCode = filters.eventCode;
  if (filters.name !== undefined) where.name = literalSubstring(filters.name);
  if (filters.venue !== undefined)
    where.venue = literalSubstring(filters.venue);
  if (filters.category !== undefined) where.category = filters.category;

  const orderBy: Prisma.EventOrderByWithRelationInput[] = [];
  if (filters.sort === 'recent') orderBy.push({ createdAt: 'desc' });
  if (filters.sort === 'price-asc') orderBy.push({ ticketPriceMinor: 'asc' });
  if (filters.sort === 'price-desc') orderBy.push({ ticketPriceMinor: 'desc' });
  orderBy.push({ dateTime: 'asc' }, { id: 'asc' });

  const events = await database.event.findMany({
    where,
    orderBy,
    select: eventFields,
  });
  return events.map(toEventDetails);
}

export async function findManagedEvents(
  database: PrismaClient,
): Promise<EventDetails[]> {
  const events = await database.event.findMany({
    where: { deletedAt: null },
    orderBy: [{ dateTime: 'asc' }, { id: 'asc' }],
    select: eventFields,
  });
  return events.map(toEventDetails);
}

export async function updateEvent(
  database: PrismaClient,
  id: string,
  { venueConfiguration, ...changes }: EventUpdate,
): Promise<EventDetails> {
  if (venueConfiguration) {
    return withActiveEvent(database, id, async (transaction) => {
      const layout = await replaceVenueSeats(
        transaction,
        id,
        venueConfiguration,
      );
      const event = await transaction.event.update({
        where: { id },
        data: { ...changes, ...layout },
        select: eventFields,
      });
      return toEventDetails(event);
    }).catch(translateEventCodeConflict);
  }
  const [event] = await database.event
    .updateManyAndReturn({
      where: { id, deletedAt: null },
      data: changes,
      select: eventFields,
    })
    .catch(translateEventCodeConflict);
  if (!event) throw new EventNotFound();
  return toEventDetails(event);
}

export async function deleteEvent(
  database: PrismaClient,
  id: string,
  deletedAt: Date,
): Promise<void> {
  await withActiveEvent(database, id, async (transaction) => {
    const confirmedBooking = await transaction.booking.findFirst({
      where: { eventId: id, status: 'CONFIRMED' },
      select: { id: true },
    });
    if (confirmedBooking) throw new EventHasActiveBookings();

    await transaction.event.update({
      where: { id },
      data: { deletedAt },
      select: { id: true },
    });
  });
}

export async function addEventSeats(
  database: PrismaClient,
  id: string,
  seats: number,
): Promise<EventDetails> {
  const event = await withActiveEvent(
    database,
    id,
    async (transaction, current) => {
      if (seats > maxEventInteger - current.totalCapacity) {
        throw new InventoryLimitExceeded();
      }

      if (current.bookingMode === 'ASSIGNED_SEATING') {
        if (seats > 2_000 - current.totalCapacity) {
          throw new InventoryLimitExceeded();
        }
        const previous = await transaction.eventSeat.aggregate({
          where: { eventId: id, seatId: { startsWith: 'EXT-' } },
          _max: { seatNumber: true },
        });
        const lastNumber = Math.max(
          current.totalCapacity,
          previous._max.seatNumber ?? 0,
        );
        const overflowSeats = Array.from({ length: seats }, (_, idx) => {
          const seatNumber = lastNumber + idx + 1;
          return {
            eventId: id,
            seatId: `EXT-${seatNumber}`,
            blockId: 'overflow',
            rowLabel: 'EXT',
            seatNumber,
            seatClass: 'classic',
          };
        });
        await transaction.eventSeat.createMany({ data: overflowSeats });
      }

      return transaction.event.update({
        where: { id },
        data: {
          seatsAvailable: { increment: seats },
          totalCapacity: { increment: seats },
        },
        select: eventFields,
      });
    },
  );
  return toEventDetails(event);
}

function literalSubstring(text: string) {
  return {
    contains: text.replace(/[\\%_]/g, '\\$&'),
    mode: 'insensitive' as const,
  };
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
