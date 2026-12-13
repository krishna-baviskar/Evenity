import { numberedLayout } from '../events/numbered-layout.ts';
import {
  materializeSeats,
  type VenueConfiguration,
} from '../events/venue-seating.ts';
import type { PrismaClient } from '../generated/prisma/client.ts';
import {
  collectBalancedTmdbMovies,
  DEFAULT_TMDB_LANGUAGES,
  toCinemaEventMetadata,
} from '../integrations/tmdb/normalizer.ts';
import type { TmdbClient } from '../integrations/tmdb/client.ts';
import type { NormalizedTmdbMovie } from '../integrations/tmdb/types.ts';
import {
  persistPlannedEventsInBatches,
  readSyncBaselineCheckpoint,
  writeSyncBaselineCheckpoint,
  type PlannedCatalogueEvent,
} from './catalogue-persistence.ts';
import { buildDemoLiveEventPlans } from './generate-demo-events.ts';
import {
  buildDistributedDayOffset,
  formatEventCode,
  HallScheduleTracker,
  IST_SCREENING_SLOTS,
  istDateString,
  scheduleFutureSlot,
} from './generate-showtimes.ts';
import {
  buildCatalogueVenuePlans,
  CITY_CODES,
  ensureCatalogueVenues,
  resolveSelectedCities,
  type PersistedHallRecord,
  type SupportedCity,
} from './generate-venues.ts';
import { computeCategoryPriceMinor, computeClassPrices } from './pricing.ts';
import {
  sanitizeDatabaseConnectionInfo,
  type SanitizedDatabaseInfo,
} from './safety.ts';

export interface MovieScreeningPlanOptions {
  movies: readonly NormalizedTmdbMovie[];
  halls: readonly PersistedHallRecord[];
  tracker: HallScheduleTracker;
  now: Date;
  existingEventsByCode: ReadonlyMap<
    string,
    { id: string; dateTime: Date; deletedAt: Date | null }
  >;
  existingUpcomingSeriesCities: ReadonlySet<string>;
  rollPastScreenings?: boolean | undefined;
  assignedRatio?: number | undefined;
}

export interface MovieScreeningPlanResult {
  planned: PlannedCatalogueEvent[];
  skippedExisting: number;
  skippedUnreleased: number;
  multiScreeningMovieCount: number;
}

export function buildMovieScreeningPlans(
  options: MovieScreeningPlanOptions,
): MovieScreeningPlanResult {
  const hallsByCity = new Map<SupportedCity, PersistedHallRecord[]>();
  for (const hall of options.halls) {
    if (hall.layout.venueType !== 'cinema') continue;
    const list = hallsByCity.get(hall.city) ?? [];
    list.push(hall);
    hallsByCity.set(hall.city, list);
  }
  const cities = [...hallsByCity.keys()];
  if (cities.length === 0) {
    return {
      planned: [],
      skippedExisting: 0,
      skippedUnreleased: options.movies.length,
      multiScreeningMovieCount: 0,
    };
  }

  const assignedRatio = options.assignedRatio ?? 0.25;
  const totalMovies = options.movies.length;
  const multiScreeningTarget =
    totalMovies >= 40
      ? Math.min(40, Math.floor(totalMovies * 0.2))
      : Math.floor(totalMovies * 0.25);

  const planned: PlannedCatalogueEvent[] = [];
  let skippedExisting = 0;
  let skippedUnreleased = 0;
  let multiScreeningMovieCount = 0;
  const istCompact = istDateString(options.now).replaceAll('-', '');

  for (let i = 0; i < totalMovies; i += 1) {
    const movie = options.movies[i]!;
    const meta = toCinemaEventMetadata(movie);
    const minReleaseDate = movie.indianReleaseDate ?? movie.releaseDate;
    const screeningCount = i < multiScreeningTarget ? 2 : 1;
    let movieScheduled = 0;

    for (let s = 0; s < screeningCount; s += 1) {
      const cityIndex = (i + s * 3) % cities.length;
      const city = cities[cityIndex]!;
      const cityCode = CITY_CODES[city];
      const baseEventCode = formatEventCode(
        `DEMO-TMDB-${movie.tmdbId}-${cityCode}-${String(s + 1).padStart(2, '0')}`,
      );

      let eventCode = baseEventCode;
      const existing = options.existingEventsByCode.get(baseEventCode);
      if (existing) {
        if (existing.dateTime > options.now || !options.rollPastScreenings) {
          skippedExisting += 1;
          continue;
        }
        const seriesCityKey = `${movie.seriesId}::${city}`;
        if (options.existingUpcomingSeriesCities.has(seriesCityKey)) {
          skippedExisting += 1;
          continue;
        }
        eventCode = formatEventCode(
          `DEMO-TMDB-${movie.tmdbId}-${cityCode}-${istCompact}-${String(s + 1).padStart(2, '0')}`,
        );
        if (options.existingEventsByCode.has(eventCode)) {
          skippedExisting += 1;
          continue;
        }
      }

      const cityCinemaHalls = hallsByCity.get(city) ?? [];
      const imaxHall = cityCinemaHalls.find((h) => h.role === 'cinema-imax');
      const vipHall = cityCinemaHalls.find((h) => h.role === 'cinema-vip');
      const gaHall = cityCinemaHalls.find((h) => h.role === 'cinema-classic');

      const preferAssigned =
        s === 0 && (i === 0 || i < Math.ceil(totalMovies * assignedRatio));
      const hall =
        (preferAssigned
          ? i % 3 === 0
            ? (vipHall ?? imaxHall)
            : (imaxHall ?? vipHall)
          : (gaHall ?? imaxHall)) ?? cityCinemaHalls[0]!;

      const useAssigned =
        preferAssigned && hall.layout.bookingMode === 'ASSIGNED_SEATING';
      const venueLayout: VenueConfiguration = useAssigned
        ? hall.layout
        : {
            bookingMode: 'GENERAL_ADMISSION',
            venueType: 'cinema',
          };
      const capacity = useAssigned
        ? materializeSeats(hall.layout.blocks ?? []).length
        : (gaHall?.capacity ?? 180);

      const durationMinutes = meta.durationMinutes ?? 120;
      const dateTime = scheduleFutureSlot({
        tracker: options.tracker,
        hallId: hall.id,
        durationMinutes,
        turnaroundMinutes: hall.turnaroundMinutes,
        now: options.now,
        // Ensure first featured movie with banner/poster lands early for hero showcase
        preferredDayOffset:
          i === 0 && s === 0 ? 1 : buildDistributedDayOffset(i * 2 + s),
        preferredSlotIndex:
          i === 0 && s === 0
            ? 3 // 19:30 IST prime evening
            : (i + s) % IST_SCREENING_SLOTS.length,
        slots: IST_SCREENING_SLOTS,
        minReleaseDate,
      });

      if (!dateTime) {
        if (s === 0) skippedUnreleased += 1;
        continue;
      }

      const basePrice = computeCategoryPriceMinor('cinema', eventCode);
      const seatClasses = useAssigned
        ? [...new Set((hall.layout.blocks ?? []).map((b) => b.seatClass))]
        : [];
      const classPrices = useAssigned
        ? computeClassPrices(basePrice, seatClasses)
        : undefined;

      planned.push({
        eventCode,
        seriesId: meta.seriesId,
        name: meta.name,
        category: 'cinema',
        city,
        venue: `${hall.venueName} · ${hall.name}`,
        venueId: hall.venueId,
        hallId: hall.id,
        language: meta.language,
        genre: meta.genre,
        performer: meta.performer,
        synopsis: meta.synopsis,
        dateTime,
        ...(meta.durationMinutes !== undefined && {
          durationMinutes: meta.durationMinutes,
        }),
        ticketPriceMinor: basePrice,
        ...(classPrices ? { classPrices } : {}),
        seatsAvailable: capacity,
        totalCapacity: capacity,
        bookingMode: 'ASSIGNED_SEATING',
        venueLayout: numberedLayout(
          capacity,
          venueLayout.venueType,
          venueLayout,
        ),
        posterUrl: meta.posterUrl,
        bannerUrl: meta.bannerUrl,
        trailerUrl: meta.trailerUrl,
        ageGuidance: meta.ageGuidance,
        organizer: meta.organizer,
        cancellationPolicy: meta.cancellationPolicy,
        isTmdbMovie: true,
      });
      movieScheduled += 1;
    }

    if (movieScheduled > 1) {
      multiScreeningMovieCount += 1;
    }
  }

  return {
    planned,
    skippedExisting,
    skippedUnreleased,
    multiScreeningMovieCount,
  };
}

export interface CatalogueImportOptions {
  database: PrismaClient;
  connectionString: string;
  tmdbClient?: TmdbClient | undefined;
  moviesTarget?: number | undefined;
  demoEventsTarget?: number | undefined;
  region?: string | undefined;
  languages?: readonly string[] | undefined;
  cities?: readonly string[] | undefined;
  apply?: boolean | undefined;
  rollPastScreenings?: boolean | undefined;
  batchSize?: number | undefined;
  now?: Date | undefined;
  onBeforeBatchWrite?:
    ((batchIndex: number) => void | Promise<void>) | undefined;
}

export interface CatalogueImportPlanSummary {
  database: SanitizedDatabaseInfo;
  requestedMovies: number;
  requestedDemoEvents: number;
  selectedCities: SupportedCity[];
  venuesExisting: number;
  venuesToCreate: number;
  hallsExisting: number;
  hallsToCreate: number;
  uniqueMoviesFetched: number;
  movieScreeningsPlanned: number;
  multiScreeningMovieCount: number;
  demoEventsPlanned: number;
  skippedUnreleasedMovies: number;
  existingMatchingEvents: number;
  proposedInserts: number;
  proposedUpdates: number;
  estimatedAssignedEvents: number;
  estimatedGeneralEvents: number;
  estimatedSeatsToInsert: number;
}

export interface CatalogueImportResult {
  apply: boolean;
  plan: CatalogueImportPlanSummary;
  applied: {
    insertedEvents: number;
    insertedAssignedEvents: number;
    insertedGeneralEvents: number;
    insertedSeats: number;
    skippedDuplicates: number;
    failedBatches: number;
  };
}

export async function runCatalogueImport(
  options: CatalogueImportOptions,
): Promise<CatalogueImportResult> {
  const now = options.now ?? new Date();
  const apply = Boolean(options.apply);
  const moviesTarget = Math.max(0, options.moviesTarget ?? 200);
  const demoEventsTarget = Math.max(0, options.demoEventsTarget ?? 160);
  const selectedCities = resolveSelectedCities(options.cities);
  const dbInfo = sanitizeDatabaseConnectionInfo(options.connectionString);

  // 1. Fetch & normalize TMDB movies before touching database writes
  let fetchedMovies: NormalizedTmdbMovie[] = [];
  if (moviesTarget > 0) {
    if (!options.tmdbClient) {
      throw new Error(
        'TMDB client is required when requested movie count is greater than 0.',
      );
    }
    const maxPagesPerSource = moviesTarget <= 30 ? 2 : 5;
    const collected = await collectBalancedTmdbMovies(options.tmdbClient, {
      targetCount: moviesTarget,
      region: options.region ?? 'IN',
      languages: options.languages ?? DEFAULT_TMDB_LANGUAGES,
      maxPagesPerSource,
      now,
    });
    fetchedMovies = collected.movies;
  }

  // 2. Inspect existing events and schedules in DB (read-only during dry-run)
  const existingEvents = await options.database.event.findMany({
    select: {
      id: true,
      eventCode: true,
      seriesId: true,
      city: true,
      hallId: true,
      dateTime: true,
      durationMinutes: true,
      deletedAt: true,
    },
  });

  const existingByCode = new Map(existingEvents.map((e) => [e.eventCode, e]));
  const existingUpcomingSeriesCities = new Set<string>();
  const tracker = new HallScheduleTracker();
  for (const ev of existingEvents) {
    if (ev.deletedAt === null && ev.hallId) {
      tracker.seed(ev.hallId, ev.dateTime, ev.durationMinutes ?? 120, 30);
    }
    if (ev.deletedAt === null && ev.seriesId && ev.city && ev.dateTime > now) {
      existingUpcomingSeriesCities.add(`${ev.seriesId}::${ev.city}`);
    }
  }

  // 3. Ensure or plan venues & halls (dryRun = !apply)
  const venuePlans = buildCatalogueVenuePlans(selectedCities);
  const venueSummary = await ensureCatalogueVenues(
    options.database,
    venuePlans,
    !apply,
  );

  // 4. Plan movie screenings & demo live shows
  const screeningResult = buildMovieScreeningPlans({
    movies: fetchedMovies,
    halls: venueSummary.halls,
    tracker,
    now,
    existingEventsByCode: existingByCode,
    existingUpcomingSeriesCities,
    rollPastScreenings: options.rollPastScreenings,
  });

  const demoPlans =
    demoEventsTarget > 0
      ? buildDemoLiveEventPlans({
          halls: venueSummary.halls,
          tracker,
          now,
          targetCount: demoEventsTarget,
        })
      : [];

  const demoEventsToInsert: PlannedCatalogueEvent[] = [];
  let demoSkippedExisting = 0;

  for (const demo of demoPlans) {
    const existing = existingByCode.get(demo.eventCode);
    if (existing) {
      if (existing.dateTime > now || !options.rollPastScreenings) {
        demoSkippedExisting += 1;
        continue;
      }
      const rolledCode = formatEventCode(
        `${demo.eventCode}-${istDateString(now).replaceAll('-', '')}`,
      );
      if (existingByCode.has(rolledCode)) {
        demoSkippedExisting += 1;
        continue;
      }
      demoEventsToInsert.push({
        ...demo,
        eventCode: rolledCode,
        isTmdbMovie: false,
      });
    } else {
      demoEventsToInsert.push({
        ...demo,
        isTmdbMovie: false,
      });
    }
  }

  const allPlanned = [...screeningResult.planned, ...demoEventsToInsert];
  const estimatedAssignedEvents = allPlanned.filter(
    (e) => e.bookingMode === 'ASSIGNED_SEATING',
  ).length;
  const estimatedGeneralEvents = allPlanned.length - estimatedAssignedEvents;
  const estimatedSeatsToInsert = allPlanned
    .filter((e) => e.bookingMode === 'ASSIGNED_SEATING')
    .reduce((sum, e) => sum + e.totalCapacity, 0);

  const plan: CatalogueImportPlanSummary = {
    database: dbInfo,
    requestedMovies: moviesTarget,
    requestedDemoEvents: demoEventsTarget,
    selectedCities,
    venuesExisting: venueSummary.existingVenues,
    venuesToCreate: venueSummary.createdVenues,
    hallsExisting: venueSummary.existingHalls,
    hallsToCreate: venueSummary.createdHalls,
    uniqueMoviesFetched: fetchedMovies.length,
    movieScreeningsPlanned: screeningResult.planned.length,
    multiScreeningMovieCount: screeningResult.multiScreeningMovieCount,
    demoEventsPlanned: demoEventsToInsert.length,
    skippedUnreleasedMovies: screeningResult.skippedUnreleased,
    existingMatchingEvents:
      screeningResult.skippedExisting + demoSkippedExisting,
    proposedInserts: allPlanned.length,
    proposedUpdates: 0,
    estimatedAssignedEvents,
    estimatedGeneralEvents,
    estimatedSeatsToInsert,
  };

  if (!apply) {
    return {
      apply: false,
      plan,
      applied: {
        insertedEvents: 0,
        insertedAssignedEvents: 0,
        insertedGeneralEvents: 0,
        insertedSeats: 0,
        skippedDuplicates: 0,
        failedBatches: 0,
      },
    };
  }

  const persistOutcome = await persistPlannedEventsInBatches(
    options.database,
    allPlanned,
    {
      batchSize: options.batchSize,
      onBeforeBatchWrite: options.onBeforeBatchWrite,
    },
  );

  if (Object.keys(persistOutcome.baselines).length > 0) {
    const existingBaselines = await readSyncBaselineCheckpoint(
      options.database,
    );
    await writeSyncBaselineCheckpoint(
      options.database,
      { ...existingBaselines, ...persistOutcome.baselines },
      {
        operation: 'IMPORT',
        processedCount: persistOutcome.insertedEvents,
        now,
      },
    );
  }

  return {
    apply: true,
    plan,
    applied: {
      insertedEvents: persistOutcome.insertedEvents,
      insertedAssignedEvents: persistOutcome.insertedAssignedEvents,
      insertedGeneralEvents: persistOutcome.insertedGeneralEvents,
      insertedSeats: persistOutcome.insertedSeats,
      skippedDuplicates: persistOutcome.skippedDuplicates,
      failedBatches: persistOutcome.failedBatches,
    },
  };
}
