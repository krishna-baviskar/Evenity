import { auditBookingIntegrity } from '../bookings/integrity-audit.ts';
import type { PrismaClient } from '../generated/prisma/client.ts';

export type BookingIntegrityReport = Awaited<
  ReturnType<typeof auditBookingIntegrity>
>;

export interface CatalogueVerificationReport {
  verifiedAt: string;
  uniqueTmdbMovieCount: number;
  demoLiveEventCount: number;
  totalScreeningCount: number;
  totalEventCount: number;
  upcomingPublishedCount: number;
  cityDistribution: Record<string, number>;
  categoryDistribution: Record<string, number>;
  venueCount: number;
  hallCount: number;
  assignedSeatingEventCount: number;
  generalAdmissionEventCount: number;
  persistentSeatCount: number;
  missingArtworkCount: number;
  duplicateEventCount: number;
  invalidScheduledDateCount: number;
  bookingIntegrity: BookingIntegrityReport;
  databaseFootprintBytes?: {
    databaseBytes: string;
    eventsBytes: string;
    eventSeatsBytes: string;
  };
}

const TMDB_CODE_REGEX = /^DEMO-TMDB-(\d+)-/;

export async function verifyCatalogue(
  database: PrismaClient,
  now: Date = new Date(),
): Promise<CatalogueVerificationReport> {
  const [events, venueCount, hallCount, persistentSeatCount, bookingIntegrity] =
    await Promise.all([
      database.event.findMany({
        where: { deletedAt: null },
        select: {
          id: true,
          eventCode: true,
          seriesId: true,
          city: true,
          category: true,
          dateTime: true,
          hallId: true,
          bookingMode: true,
          publicationStatus: true,
          posterUrl: true,
          bannerUrl: true,
        },
      }),
      database.venue.count(),
      database.venueHall.count(),
      database.eventSeat.count(),
      auditBookingIntegrity(database),
    ]);

  const tmdbMovieIds = new Set<number>();
  let demoLiveEventCount = 0;
  let totalScreeningCount = 0;
  let upcomingPublishedCount = 0;
  let assignedSeatingEventCount = 0;
  let generalAdmissionEventCount = 0;
  let missingArtworkCount = 0;
  let invalidScheduledDateCount = 0;

  const cityDistribution: Record<string, number> = {};
  const categoryDistribution: Record<string, number> = {};
  const seenCodes = new Set<string>();
  const seenSeriesHallSlots = new Set<string>();
  let duplicateEventCount = 0;

  for (const ev of events) {
    if (seenCodes.has(ev.eventCode)) {
      duplicateEventCount += 1;
    }
    seenCodes.add(ev.eventCode);

    if (ev.seriesId && ev.hallId) {
      const slotKey = `${ev.seriesId}::${ev.hallId}::${ev.dateTime.toISOString()}`;
      if (seenSeriesHallSlots.has(slotKey)) {
        duplicateEventCount += 1;
      }
      seenSeriesHallSlots.add(slotKey);
    }

    const tmdbMatch = ev.eventCode.match(TMDB_CODE_REGEX);
    if (tmdbMatch) {
      tmdbMovieIds.add(Number(tmdbMatch[1]));
      totalScreeningCount += 1;
    } else if (ev.eventCode.startsWith('DEMO-')) {
      demoLiveEventCount += 1;
    }

    if (ev.publicationStatus === 'PUBLISHED' && ev.dateTime > now) {
      upcomingPublishedCount += 1;
    } else if (
      ev.eventCode.startsWith('DEMO-') &&
      ev.publicationStatus === 'PUBLISHED' &&
      ev.dateTime <= now
    ) {
      invalidScheduledDateCount += 1;
    }

    if (ev.bookingMode === 'ASSIGNED_SEATING') {
      assignedSeatingEventCount += 1;
    } else {
      generalAdmissionEventCount += 1;
    }

    if (!ev.posterUrl || !ev.bannerUrl) {
      missingArtworkCount += 1;
    }

    const cityKey = ev.city ?? 'Unspecified';
    cityDistribution[cityKey] = (cityDistribution[cityKey] ?? 0) + 1;
    categoryDistribution[ev.category] =
      (categoryDistribution[ev.category] ?? 0) + 1;
  }

  let databaseFootprintBytes: CatalogueVerificationReport['databaseFootprintBytes'];
  try {
    const [sizes] = await database.$queryRaw<
      Array<{
        dbBytes: bigint;
        eventsBytes: bigint;
        seatsBytes: bigint;
      }>
    >`
      SELECT
        pg_database_size(current_database()) AS "dbBytes",
        pg_total_relation_size('events') AS "eventsBytes",
        pg_total_relation_size('event_seats') AS "seatsBytes"
    `;
    if (sizes) {
      databaseFootprintBytes = {
        databaseBytes: sizes.dbBytes.toString(),
        eventsBytes: sizes.eventsBytes.toString(),
        eventSeatsBytes: sizes.seatsBytes.toString(),
      };
    }
  } catch {
    /* Non-critical diagnostic when role lacks pg_database_size privilege */
  }

  return {
    verifiedAt: now.toISOString(),
    uniqueTmdbMovieCount: tmdbMovieIds.size,
    demoLiveEventCount,
    totalScreeningCount,
    totalEventCount: events.length,
    upcomingPublishedCount,
    cityDistribution,
    categoryDistribution,
    venueCount,
    hallCount,
    assignedSeatingEventCount,
    generalAdmissionEventCount,
    persistentSeatCount,
    missingArtworkCount,
    duplicateEventCount,
    invalidScheduledDateCount,
    bookingIntegrity,
    ...(databaseFootprintBytes ? { databaseFootprintBytes } : {}),
  };
}
