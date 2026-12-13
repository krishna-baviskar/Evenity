import { randomUUID } from 'node:crypto';
import type { ShowtimeSummary } from '@evenity/contracts';
import { z } from 'zod';

import type { Prisma, PrismaClient } from '../generated/prisma/client.ts';
import { InvalidRequest } from '../http/errors.ts';
import {
  EventCodeConflict,
  EventNotFound,
  ShowtimeOverlap,
  VenueNotFound,
} from './errors.ts';
import { maxEventInteger } from './event-input.ts';
import { withEventTransaction } from './event-lock.ts';
import { materializeSeats, venueConfigurationSchema } from './venue-seating.ts';
import { numberedLayout } from './numbered-layout.ts';

const eventCodePattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const isoTimestamp = z.iso.datetime({ offset: true });

export const scheduleShowtimesSchema = z.strictObject({
  venueId: z.uuid().optional(),
  hallId: z.uuid().optional(),
  durationMinutes: z.int().min(15).max(1440).default(120),
  occurrences: z
    .array(
      z.strictObject({
        eventCode: z
          .string()
          .trim()
          .regex(eventCodePattern)
          .transform((v) => v.toUpperCase()),
        dateTime: isoTimestamp.transform((v) => new Date(v)),
        ticketPriceMinor: z.int().min(0).max(maxEventInteger).optional(),
      }),
    )
    .min(1)
    .max(24),
});

export const classPricingSchema = z.strictObject({
  classPrices: z
    .record(
      z.string().trim().min(1).max(32),
      z.int().min(0).max(maxEventInteger),
    )
    .refine(
      (map) => Object.keys(map).length > 0 && Object.keys(map).length <= 16,
    ),
});

export const publicationStatusSchema = z.strictObject({
  publicationStatus: z.enum([
    'DRAFT',
    'PUBLISHED',
    'PAUSED',
    'COMPLETED',
    'CANCELLED',
    'ARCHIVED',
  ]),
});

function toShowtimeSummary(row: {
  id: string;
  eventCode: string;
  dateTime: Date;
  venue: string;
  ticketPriceMinor: number;
  seatsAvailable: number;
  totalCapacity: number;
  bookingMode: 'GENERAL_ADMISSION' | 'ASSIGNED_SEATING';
  durationMinutes: number | null;
}): ShowtimeSummary {
  return {
    id: row.id,
    eventCode: row.eventCode,
    dateTime: row.dateTime.toISOString(),
    venue: row.venue,
    ticketPriceMinor: row.ticketPriceMinor,
    seatsAvailable: row.seatsAvailable,
    totalCapacity: row.totalCapacity,
    ...(row.bookingMode === 'ASSIGNED_SEATING'
      ? { bookingMode: row.bookingMode }
      : {}),
    durationMinutes: row.durationMinutes,
  };
}

export async function listEventShowtimes(
  database: PrismaClient,
  eventId: string,
): Promise<ShowtimeSummary[]> {
  const anchor = await database.event.findFirst({
    where: { id: eventId, deletedAt: null },
    select: {
      id: true,
      eventCode: true,
      dateTime: true,
      venue: true,
      ticketPriceMinor: true,
      seatsAvailable: true,
      totalCapacity: true,
      bookingMode: true,
      durationMinutes: true,
      seriesId: true,
    },
  });
  if (!anchor) throw new EventNotFound();

  if (!anchor.seriesId) {
    return [toShowtimeSummary(anchor)];
  }

  const siblings = await database.event.findMany({
    where: {
      seriesId: anchor.seriesId,
      deletedAt: null,
      publicationStatus: 'PUBLISHED',
    },
    orderBy: [{ dateTime: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      eventCode: true,
      dateTime: true,
      venue: true,
      ticketPriceMinor: true,
      seatsAvailable: true,
      totalCapacity: true,
      bookingMode: true,
      durationMinutes: true,
    },
  });
  return siblings.length > 0
    ? siblings.map(toShowtimeSummary)
    : [toShowtimeSummary(anchor)];
}

export async function scheduleEventShowtimes(
  database: PrismaClient,
  primaryEventId: string,
  input: z.output<typeof scheduleShowtimesSchema>,
): Promise<ShowtimeSummary[]> {
  return withEventTransaction(database, async (tx) => {
    const primary = await tx.event.findFirst({
      where: { id: primaryEventId, deletedAt: null },
    });
    if (!primary) throw new EventNotFound();

    const venueId = input.venueId ?? primary.venueId ?? null;
    const hallId = input.hallId ?? primary.hallId ?? null;
    let turnaroundMinutes = 30;
    let hallLayout: z.output<typeof venueConfigurationSchema> | undefined;

    if (hallId) {
      // Lock the hall row so concurrent showtime schedules serialize cleanly
      const [lockedHall] = await tx.$queryRaw<
        Array<{
          id: string;
          venueId: string;
          turnaroundMinutes: number;
          layout: Prisma.JsonValue;
        }>
      >`
        SELECT "id", "venue_id" AS "venueId",
               "turnaround_minutes" AS "turnaroundMinutes",
               "layout"
        FROM "venue_halls"
        WHERE "id" = ${hallId}::uuid
        FOR UPDATE
      `;
      if (!lockedHall || (venueId && lockedHall.venueId !== venueId)) {
        throw new VenueNotFound();
      }
      turnaroundMinutes = lockedHall.turnaroundMinutes;
      const parsedLayout = venueConfigurationSchema.safeParse(
        lockedHall.layout,
      );
      if (parsedLayout.success) hallLayout = parsedLayout.data;
    }

    const effectiveLayout = numberedLayout(
      primary.totalCapacity,
      primary.category,
      hallLayout ??
        (primary.venueLayout
          ? venueConfigurationSchema.safeParse(primary.venueLayout).data
          : undefined),
    );

    const seriesId = primary.seriesId ?? randomUUID();

    // Update primary event with seriesId, venueId, hallId, and durationMinutes
    await tx.event.update({
      where: { id: primary.id },
      data: {
        seriesId,
        venueId,
        hallId,
        durationMinutes: input.durationMinutes,
      },
    });

    // Check overlap across existing hall schedules + all requested occurrences
    const windowMs = (input.durationMinutes + turnaroundMinutes) * 60_000;
    const existingInHall = hallId
      ? await tx.event.findMany({
          where: { hallId, deletedAt: null },
          select: { id: true, dateTime: true, durationMinutes: true },
        })
      : [
          {
            id: primary.id,
            dateTime: primary.dateTime,
            durationMinutes: input.durationMinutes,
          },
        ];

    const scheduledWindows = existingInHall.map((ev) => {
      const start = ev.dateTime.getTime();
      const dur = ev.durationMinutes ?? input.durationMinutes;
      return { start, end: start + (dur + turnaroundMinutes) * 60_000 };
    });

    for (const occ of input.occurrences) {
      const start = occ.dateTime.getTime();
      const end = start + windowMs;
      if (scheduledWindows.some((w) => start < w.end && w.start < end)) {
        throw new ShowtimeOverlap();
      }
      scheduledWindows.push({ start, end });
    }

    const seatsTemplate =
      effectiveLayout?.bookingMode === 'ASSIGNED_SEATING'
        ? materializeSeats(effectiveLayout.blocks ?? [])
        : undefined;
    const capacity = seatsTemplate?.length ?? primary.totalCapacity;

    for (const occ of input.occurrences) {
      const resolvedVenueLayout =
        (effectiveLayout as Prisma.InputJsonObject | undefined) ??
        (primary.venueLayout && typeof primary.venueLayout === 'object'
          ? (primary.venueLayout as Prisma.InputJsonObject)
          : undefined);
      try {
        await tx.event.create({
          data: {
            eventCode: occ.eventCode,
            name: primary.name,
            city: primary.city,
            language: primary.language,
            genre: primary.genre,
            performer: primary.performer,
            synopsis: primary.synopsis,
            venue: primary.venue,
            category: primary.category,
            dateTime: occ.dateTime,
            ticketPriceMinor: occ.ticketPriceMinor ?? primary.ticketPriceMinor,
            seatsAvailable: capacity,
            totalCapacity: capacity,
            bookingMode: effectiveLayout?.bookingMode ?? primary.bookingMode,
            ...(resolvedVenueLayout !== undefined && {
              venueLayout: resolvedVenueLayout,
            }),
            publicationStatus: primary.publicationStatus,
            venueId,
            hallId,
            seriesId,
            durationMinutes: input.durationMinutes,
            ...(primary.classPrices !== null && {
              classPrices: primary.classPrices as Prisma.InputJsonObject,
            }),
            posterUrl: primary.posterUrl,
            bannerUrl: primary.bannerUrl,
            trailerUrl: primary.trailerUrl,
            ageGuidance: primary.ageGuidance,
            organizer: primary.organizer,
            cancellationPolicy: primary.cancellationPolicy,
            ...(seatsTemplate && {
              eventSeats: { createMany: { data: seatsTemplate } },
            }),
          },
        });
      } catch (error) {
        if (
          error &&
          typeof error === 'object' &&
          'code' in error &&
          error.code === 'P2002'
        ) {
          throw new EventCodeConflict();
        }
        throw error;
      }
    }

    const allShowtimes = await tx.event.findMany({
      where: { seriesId, deletedAt: null },
      orderBy: [{ dateTime: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        eventCode: true,
        dateTime: true,
        venue: true,
        ticketPriceMinor: true,
        seatsAvailable: true,
        totalCapacity: true,
        bookingMode: true,
        durationMinutes: true,
      },
    });
    return allShowtimes.map(toShowtimeSummary);
  });
}

export async function updateEventClassPricing(
  database: PrismaClient,
  eventId: string,
  classPrices: Record<string, number>,
) {
  const normalized: Record<string, number> = {};
  for (const [key, price] of Object.entries(classPrices)) {
    const clean = key.trim().toLowerCase();
    if (!clean) throw new InvalidRequest('Seat class name cannot be blank.');
    normalized[clean] = price;
  }
  const [updated] = await database.event.updateManyAndReturn({
    where: { id: eventId, deletedAt: null },
    data: { classPrices: normalized as Prisma.InputJsonObject },
    select: { id: true, classPrices: true },
  });
  if (!updated) throw new EventNotFound();
  return { eventId: updated.id, classPrices: normalized };
}

export async function updateEventPublicationStatus(
  database: PrismaClient,
  eventId: string,
  publicationStatus: z.output<
    typeof publicationStatusSchema
  >['publicationStatus'],
) {
  const [updated] = await database.event.updateManyAndReturn({
    where: { id: eventId, deletedAt: null },
    data: { publicationStatus },
    select: { id: true, publicationStatus: true },
  });
  if (!updated) throw new EventNotFound();
  return updated;
}
