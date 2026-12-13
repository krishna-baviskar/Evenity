import type { Prisma, PrismaClient } from '../generated/prisma/client.ts';
import {
  TmdbNotFoundError,
  type TmdbClient,
} from '../integrations/tmdb/client.ts';
import { selectImageSizes } from '../integrations/tmdb/images.ts';
import {
  normalizeTmdbMovie,
  toCinemaEventMetadata,
} from '../integrations/tmdb/normalizer.ts';
import {
  readSyncBaselineCheckpoint,
  writeSyncBaselineCheckpoint,
} from './catalogue-persistence.ts';
import {
  computeEventMetadataHashes,
  hashFieldValue,
  SYNCABLE_EVENT_FIELDS,
  type EventFieldHashes,
  type SyncableEventField,
} from './safety.ts';

function assignEventUpdateField(
  target: Prisma.EventUpdateInput,
  field: SyncableEventField,
  value: string | number | null,
): void {
  if (field === 'name') {
    if (typeof value === 'string' && value.trim()) target.name = value;
    return;
  }
  if (field === 'durationMinutes') {
    target.durationMinutes = typeof value === 'number' ? value : null;
    return;
  }
  target[field] = value === null ? null : String(value);
}

const TMDB_EVENT_CODE_REGEX = /^DEMO-TMDB-(\d+)-/;

export interface SynchronizeCatalogueOptions {
  database: PrismaClient;
  tmdbClient: TmdbClient;
  limit?: number | undefined;
  apply?: boolean | undefined;
  now?: Date | undefined;
}

export interface SynchronizeCatalogueResult {
  apply: boolean;
  scannedEvents: number;
  uniqueMoviesSynced: number;
  updatedEvents: number;
  unchangedEvents: number;
  preservedAdminCustomizations: number;
  missingUpstreamIds: number[];
  failedMovieIds: number[];
}

export async function synchronizeTmdbCatalogue(
  options: SynchronizeCatalogueOptions,
): Promise<SynchronizeCatalogueResult> {
  const apply = Boolean(options.apply);
  const now = options.now ?? new Date();

  const events = await options.database.event.findMany({
    where: {
      deletedAt: null,
      eventCode: { startsWith: 'DEMO-TMDB-' },
    },
    orderBy: [{ dateTime: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      eventCode: true,
      name: true,
      synopsis: true,
      posterUrl: true,
      bannerUrl: true,
      trailerUrl: true,
      genre: true,
      language: true,
      performer: true,
      durationMinutes: true,
      ageGuidance: true,
    },
  });

  const eventsByTmdbId = new Map<number, typeof events>();
  for (const ev of events) {
    const match = ev.eventCode.match(TMDB_EVENT_CODE_REGEX);
    if (!match) continue;
    const tmdbId = Number(match[1]);
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) continue;
    const list = eventsByTmdbId.get(tmdbId) ?? [];
    list.push(ev);
    eventsByTmdbId.set(tmdbId, list);
  }

  let targetMovieIds = [...eventsByTmdbId.keys()];
  if (options.limit !== undefined && options.limit > 0) {
    targetMovieIds = targetMovieIds.slice(0, options.limit);
  }

  if (targetMovieIds.length === 0) {
    return {
      apply,
      scannedEvents: events.length,
      uniqueMoviesSynced: 0,
      updatedEvents: 0,
      unchangedEvents: events.length,
      preservedAdminCustomizations: 0,
      missingUpstreamIds: [],
      failedMovieIds: [],
    };
  }

  const [config, baselineMap] = await Promise.all([
    options.tmdbClient.getConfiguration(),
    readSyncBaselineCheckpoint(options.database),
  ]);
  const imageSelection = selectImageSizes(config);

  const missingUpstreamIds: number[] = [];
  const failedMovieIds: number[] = [];
  let updatedEvents = 0;
  let unchangedEvents = 0;
  let preservedAdminCustomizations = 0;
  const nextBaselines: Record<string, EventFieldHashes> = { ...baselineMap };

  const detailsList = await Promise.all(
    targetMovieIds.map(async (tmdbId) => {
      try {
        const detail = await options.tmdbClient.getMovieDetails(tmdbId);
        return { tmdbId, detail };
      } catch (err) {
        if (err instanceof TmdbNotFoundError) {
          missingUpstreamIds.push(tmdbId);
          return { tmdbId, detail: null };
        }
        failedMovieIds.push(tmdbId);
        return { tmdbId, detail: null };
      }
    }),
  );

  const pendingUpdates: Array<{
    id: string;
    eventCode: string;
    data: Prisma.EventUpdateInput;
    nextHashes: EventFieldHashes;
  }> = [];

  for (const { tmdbId, detail } of detailsList) {
    if (!detail) continue;
    const normalized = normalizeTmdbMovie(detail, imageSelection, now);
    if (!normalized) continue;
    const freshMeta = toCinemaEventMetadata(normalized);

    const freshValues: Record<SyncableEventField, string | number | null> = {
      name: freshMeta.name,
      synopsis: freshMeta.synopsis,
      posterUrl: freshMeta.posterUrl,
      bannerUrl: freshMeta.bannerUrl,
      trailerUrl: freshMeta.trailerUrl,
      genre: freshMeta.genre,
      language: freshMeta.language,
      performer: freshMeta.performer,
      durationMinutes: freshMeta.durationMinutes ?? null,
      ageGuidance: freshMeta.ageGuidance,
    };

    const linkedEvents = eventsByTmdbId.get(tmdbId) ?? [];
    for (const ev of linkedEvents) {
      const priorBaseline = baselineMap[ev.eventCode];
      const currentHashes = computeEventMetadataHashes(ev);
      const patch: Prisma.EventUpdateInput = {};
      const mergedAfter: Record<SyncableEventField, string | number | null> = {
        name: ev.name,
        synopsis: ev.synopsis,
        posterUrl: ev.posterUrl,
        bannerUrl: ev.bannerUrl,
        trailerUrl: ev.trailerUrl,
        genre: ev.genre,
        language: ev.language,
        performer: ev.performer,
        durationMinutes: ev.durationMinutes,
        ageGuidance: ev.ageGuidance,
      };
      let changed = false;

      for (const field of SYNCABLE_EVENT_FIELDS) {
        const currentValue = ev[field] ?? null;
        const freshValue = freshValues[field];

        if (
          priorBaseline &&
          currentHashes[field] !== priorBaseline[field]
        ) {
          // Admin customized this field after import/last sync -> preserve it!
          preservedAdminCustomizations += 1;
          continue;
        }

        if (hashFieldValue(currentValue) !== hashFieldValue(freshValue)) {
          assignEventUpdateField(patch, field, freshValue);
          mergedAfter[field] = freshValue;
          changed = true;
        }
      }

      if (changed) {
        pendingUpdates.push({
          id: ev.id,
          eventCode: ev.eventCode,
          data: patch,
          nextHashes: computeEventMetadataHashes(mergedAfter),
        });
      } else {
        unchangedEvents += 1;
      }
    }
  }

  if (apply && pendingUpdates.length > 0) {
    const batchSize = 20;
    for (let i = 0; i < pendingUpdates.length; i += batchSize) {
      const slice = pendingUpdates.slice(i, i + batchSize);
      await options.database.$transaction(async (tx) => {
        for (const update of slice) {
          await tx.event.update({
            where: { id: update.id },
            data: update.data,
            select: { id: true },
          });
          nextBaselines[update.eventCode] = update.nextHashes;
          updatedEvents += 1;
        }
      });
    }

    await writeSyncBaselineCheckpoint(options.database, nextBaselines, {
      operation: 'SYNC',
      processedCount: updatedEvents,
      now,
    });
  } else if (!apply) {
    updatedEvents = pendingUpdates.length;
  }

  return {
    apply,
    scannedEvents: events.length,
    uniqueMoviesSynced: targetMovieIds.length - missingUpstreamIds.length - failedMovieIds.length,
    updatedEvents,
    unchangedEvents,
    preservedAdminCustomizations,
    missingUpstreamIds,
    failedMovieIds,
  };
}
