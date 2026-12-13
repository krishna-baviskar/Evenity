import {
  materializeSeats,
  type VenueConfiguration,
} from '../events/venue-seating.ts';
import { Prisma, type PrismaClient } from '../generated/prisma/client.ts';
import { computeEventMetadataHashes, type EventFieldHashes } from './safety.ts';

export interface PlannedCatalogueEvent {
  eventCode: string;
  seriesId: string;
  name: string;
  category: string;
  city: string;
  venue: string;
  venueId: string;
  hallId: string;
  language: string | null;
  genre: string | null;
  performer: string | null;
  synopsis: string | null;
  dateTime: Date;
  durationMinutes?: number | undefined;
  ticketPriceMinor: number;
  classPrices?: Record<string, number> | undefined;
  seatsAvailable: number;
  totalCapacity: number;
  bookingMode: 'GENERAL_ADMISSION' | 'ASSIGNED_SEATING';
  venueLayout: VenueConfiguration;
  posterUrl: string | null;
  bannerUrl: string | null;
  trailerUrl?: string | null | undefined;
  ageGuidance: string | null;
  organizer: string;
  cancellationPolicy: string;
  isTmdbMovie: boolean;
}

export interface BatchPersistSummary {
  insertedEvents: number;
  insertedAssignedEvents: number;
  insertedGeneralEvents: number;
  insertedSeats: number;
  skippedDuplicates: number;
  failedBatches: number;
  baselines: Record<string, EventFieldHashes>;
}

export async function persistPlannedEventsInBatches(
  database: PrismaClient,
  events: readonly PlannedCatalogueEvent[],
  options?: {
    batchSize?: number | undefined;
    onBeforeBatchWrite?:
      ((batchIndex: number) => void | Promise<void>) | undefined;
  },
): Promise<BatchPersistSummary> {
  const batchSize = Math.max(1, Math.min(25, options?.batchSize ?? 10));
  let insertedEvents = 0;
  let insertedAssignedEvents = 0;
  let insertedGeneralEvents = 0;
  let insertedSeats = 0;
  let skippedDuplicates = 0;
  let failedBatches = 0;
  const baselines: Record<string, EventFieldHashes> = {};

  for (
    let start = 0, batchIdx = 0;
    start < events.length;
    start += batchSize, batchIdx += 1
  ) {
    const batch = events.slice(start, start + batchSize);
    try {
      if (options?.onBeforeBatchWrite) {
        await options.onBeforeBatchWrite(batchIdx);
      }

      const batchOutcome = await database.$transaction(
        async (tx) => {
          let batchInserted = 0;
          let batchAssigned = 0;
          let batchGeneral = 0;
          let batchSeats = 0;
          let batchSkipped = 0;
          const batchBaselines: Record<string, EventFieldHashes> = {};

          for (const item of batch) {
            const existing = await tx.event.findUnique({
              where: { eventCode: item.eventCode },
              select: { id: true },
            });
            if (existing) {
              batchSkipped += 1;
              continue;
            }

            if (item.bookingMode === 'ASSIGNED_SEATING') {
              const seats = materializeSeats(item.venueLayout.blocks ?? []);
              if (seats.length !== item.totalCapacity) {
                throw new Error(
                  `Seat layout mismatch for ${item.eventCode}: materialized ${seats.length} != capacity ${item.totalCapacity}`,
                );
              }

              // Create as DRAFT first so customers never see an assigned-seating event before seats exist
              const created = await tx.event.create({
                data: {
                  eventCode: item.eventCode,
                  seriesId: item.seriesId,
                  name: item.name,
                  category: item.category,
                  city: item.city,
                  venue: item.venue,
                  venueId: item.venueId,
                  hallId: item.hallId,
                  language: item.language,
                  genre: item.genre,
                  performer: item.performer,
                  synopsis: item.synopsis,
                  dateTime: item.dateTime,
                  ...(item.durationMinutes !== undefined && {
                    durationMinutes: item.durationMinutes,
                  }),
                  ticketPriceMinor: item.ticketPriceMinor,
                  ...(item.classPrices !== undefined && {
                    classPrices: item.classPrices as Prisma.InputJsonObject,
                  }),
                  seatsAvailable: seats.length,
                  totalCapacity: seats.length,
                  bookingMode: 'ASSIGNED_SEATING',
                  venueLayout: item.venueLayout as Prisma.InputJsonObject,
                  publicationStatus: 'DRAFT',
                  posterUrl: item.posterUrl,
                  bannerUrl: item.bannerUrl,
                  ...(item.trailerUrl !== undefined && {
                    trailerUrl: item.trailerUrl,
                  }),
                  ageGuidance: item.ageGuidance,
                  organizer: item.organizer,
                  cancellationPolicy: item.cancellationPolicy,
                },
                select: { id: true },
              });

              await tx.eventSeat.createMany({
                data: seats.map((s) => ({
                  eventId: created.id,
                  ...s,
                })),
              });

              const persistedCount = await tx.eventSeat.count({
                where: { eventId: created.id },
              });
              if (persistedCount !== seats.length) {
                throw new Error(
                  `Failed seat count verification for ${item.eventCode}: ${persistedCount} != ${seats.length}`,
                );
              }

              await tx.event.update({
                where: { id: created.id },
                data: { publicationStatus: 'PUBLISHED' },
                select: { id: true },
              });

              batchAssigned += 1;
              batchSeats += seats.length;
            } else {
              await tx.event.create({
                data: {
                  eventCode: item.eventCode,
                  seriesId: item.seriesId,
                  name: item.name,
                  category: item.category,
                  city: item.city,
                  venue: item.venue,
                  venueId: item.venueId,
                  hallId: item.hallId,
                  language: item.language,
                  genre: item.genre,
                  performer: item.performer,
                  synopsis: item.synopsis,
                  dateTime: item.dateTime,
                  ...(item.durationMinutes !== undefined && {
                    durationMinutes: item.durationMinutes,
                  }),
                  ticketPriceMinor: item.ticketPriceMinor,
                  seatsAvailable: item.seatsAvailable,
                  totalCapacity: item.totalCapacity,
                  bookingMode: 'GENERAL_ADMISSION',
                  venueLayout: item.venueLayout as Prisma.InputJsonObject,
                  publicationStatus: 'PUBLISHED',
                  posterUrl: item.posterUrl,
                  bannerUrl: item.bannerUrl,
                  ...(item.trailerUrl !== undefined && {
                    trailerUrl: item.trailerUrl,
                  }),
                  ageGuidance: item.ageGuidance,
                  organizer: item.organizer,
                  cancellationPolicy: item.cancellationPolicy,
                },
                select: { id: true },
              });
              batchGeneral += 1;
            }

            batchInserted += 1;
            if (item.isTmdbMovie) {
              batchBaselines[item.eventCode] = computeEventMetadataHashes({
                name: item.name,
                synopsis: item.synopsis,
                posterUrl: item.posterUrl,
                bannerUrl: item.bannerUrl,
                trailerUrl: item.trailerUrl ?? null,
                genre: item.genre,
                language: item.language,
                performer: item.performer,
                durationMinutes: item.durationMinutes ?? null,
                ageGuidance: item.ageGuidance,
              });
            }
          }

          return {
            batchInserted,
            batchAssigned,
            batchGeneral,
            batchSeats,
            batchSkipped,
            batchBaselines,
          };
        },
        { isolationLevel: 'ReadCommitted', timeout: 30_000 },
      );

      insertedEvents += batchOutcome.batchInserted;
      insertedAssignedEvents += batchOutcome.batchAssigned;
      insertedGeneralEvents += batchOutcome.batchGeneral;
      insertedSeats += batchOutcome.batchSeats;
      skippedDuplicates += batchOutcome.batchSkipped;
      Object.assign(baselines, batchOutcome.batchBaselines);
    } catch {
      failedBatches += 1;
    }
  }

  return {
    insertedEvents,
    insertedAssignedEvents,
    insertedGeneralEvents,
    insertedSeats,
    skippedDuplicates,
    failedBatches,
    baselines,
  };
}

export async function readSyncBaselineCheckpoint(
  database: PrismaClient,
): Promise<Record<string, EventFieldHashes>> {
  const latest = await database.auditLog.findFirst({
    where: {
      entityType: 'CATALOGUE',
      entityId: 'TMDB',
      action: 'CATALOGUE_SYNC_BASELINE',
    },
    orderBy: [{ createdAt: 'desc' }],
    select: { summary: true },
  });

  if (
    !latest?.summary ||
    typeof latest.summary !== 'object' ||
    Array.isArray(latest.summary)
  ) {
    return {};
  }
  const rawBaselines = (latest.summary as Record<string, unknown>).baselines;
  if (
    !rawBaselines ||
    typeof rawBaselines !== 'object' ||
    Array.isArray(rawBaselines)
  ) {
    return {};
  }
  return rawBaselines as Record<string, EventFieldHashes>;
}

export async function writeSyncBaselineCheckpoint(
  database: PrismaClient,
  mergedBaselines: Record<string, EventFieldHashes>,
  metadata: {
    operation: 'IMPORT' | 'SYNC';
    processedCount: number;
    now: Date;
  },
): Promise<void> {
  await database.auditLog.create({
    data: {
      action: 'CATALOGUE_SYNC_BASELINE',
      entityType: 'CATALOGUE',
      entityId: 'TMDB',
      outcome: 'SUCCESS',
      summary: {
        lastSyncedAt: metadata.now.toISOString(),
        operation: metadata.operation,
        processedCount: metadata.processedCount,
        baselines: mergedBaselines,
      } as unknown as Prisma.InputJsonObject,
      createdAt: metadata.now,
    },
  });
}
