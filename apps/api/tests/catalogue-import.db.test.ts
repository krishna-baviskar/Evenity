import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { Client } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';

import { createApp } from '../src/app.ts';
import { createJwtService } from '../src/auth/tokens.ts';
import { auditBookingIntegrity } from '../src/bookings/integrity-audit.ts';
import { runCatalogueImport } from '../src/catalogue/import-movies.ts';
import { synchronizeTmdbCatalogue } from '../src/catalogue/synchronize-metadata.ts';
import { verifyCatalogue } from '../src/catalogue/verify-catalogue.ts';
import { createDatabase } from '../src/database.ts';
import type { TmdbClient } from '../src/integrations/tmdb/client.ts';
import { TmdbNotFoundError } from '../src/integrations/tmdb/client.ts';
import type {
  TmdbMovieDetails,
  TmdbMovieSummary,
} from '../src/integrations/tmdb/types.ts';
import type { PrismaClient } from '../src/generated/prisma/client.ts';
import { testJwt as jwt } from './test-auth.ts';

const execFileAsync = promisify(execFile);

async function startIsolatedCatalogueTestDb() {
  const configured = process.env.TEST_DATABASE_URL;
  const container =
    configured === undefined
      ? await new PostgreSqlContainer('postgres:18')
          .withDatabase('evenity_test')
          .withUsername('evenity_test')
          .start()
      : undefined;

  let client: Client | undefined;
  let database: PrismaClient | undefined;
  let schemaCreated = false;
  const schema = `test_${randomUUID().replaceAll('-', '')}`;

  async function close() {
    try {
      await database?.$disconnect();
    } finally {
      try {
        if (schemaCreated && client) {
          await client.query(`DROP SCHEMA "${schema}" CASCADE`);
        }
      } finally {
        try {
          await client?.end();
        } finally {
          await container?.stop();
        }
      }
    }
  }

  try {
    const rawUri = configured ?? container?.getConnectionUri() ?? '';
    const parsed = URL.parse(rawUri.replace(/^postgres:\/\//, 'postgresql://'));
    if (
      !parsed ||
      parsed.protocol !== 'postgresql:' ||
      !['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname) ||
      parsed.username !== 'evenity_test' ||
      parsed.pathname !== '/evenity_test'
    ) {
      throw new Error('Isolated test DB must use loopback evenity_test role.');
    }

    client = new Client({
      connectionString: parsed.toString(),
      connectionTimeoutMillis: 5_000,
    });
    await client.connect();
    await client.query(`CREATE SCHEMA "${schema}"`);
    schemaCreated = true;

    const migrationUrl = new URL(parsed);
    migrationUrl.searchParams.set('schema', schema);
    const prismaCli = new URL(
      './build/index.js',
      import.meta.resolve('prisma/package.json'),
    );
    await execFileAsync(
      process.execPath,
      [fileURLToPath(prismaCli), 'migrate', 'deploy'],
      {
        cwd: fileURLToPath(new URL('..', import.meta.url)),
        env: { ...process.env, DATABASE_URL: migrationUrl.toString() },
        timeout: 60_000,
      },
    );

    database = createDatabase(migrationUrl.toString());
    return { database, connectionString: migrationUrl.toString(), close };
  } catch (err) {
    await close();
    throw err;
  }
}

function makeSummary(id: number, lang: string): TmdbMovieSummary {
  return {
    id,
    title: `Mock Cinema ${id}`,
    original_title: `Mock Cinema ${id}`,
    original_language: lang,
    overview: `Initial TMDB overview for movie ${id}.`,
    release_date: '2026-10-10',
    genre_ids: [18],
    poster_path: `/poster${id}.jpg`,
    backdrop_path: `/backdrop${id}.jpg`,
    adult: false,
    vote_average: 7.8,
    vote_count: 250,
    popularity: 60,
  };
}

function makeDetail(
  id: number,
  lang: string,
  overviewSuffix = 'Initial TMDB overview',
): TmdbMovieDetails {
  return {
    id,
    title: `Mock Cinema ${id}`,
    original_title: `Mock Cinema ${id}`,
    original_language: lang,
    overview: `${overviewSuffix} for movie ${id}.`,
    tagline: `Tagline ${id}`,
    release_date: '2026-10-10',
    runtime: 130,
    adult: false,
    poster_path: `/poster${id}.jpg`,
    backdrop_path: `/backdrop${id}.jpg`,
    vote_average: 7.8,
    vote_count: 250,
    popularity: 60,
    genres: [{ id: 18, name: 'Drama' }],
    spoken_languages: [{ iso_639_1: lang, english_name: lang }],
    production_countries: [{ iso_3166_1: 'IN', name: 'India' }],
    production_companies: [{ id: 1, name: 'Mock Studio' }],
    credits: {
      cast: [{ name: `Lead Actor ${id}`, order: 0 }],
      crew: [{ name: `Director ${id}`, job: 'Director' }],
    },
    videos: {
      results: [
        {
          site: 'YouTube',
          type: 'Trailer',
          key: `yt${id}abcd`,
          official: true,
        },
      ],
    },
    release_dates: {
      results: [
        {
          iso_3166_1: 'IN',
          release_dates: [
            {
              certification: 'UA',
              release_date: '2026-10-10T00:00:00.000Z',
              type: 3,
            },
          ],
        },
      ],
    },
    images: { backdrops: [], posters: [] },
  };
}

function createMockTmdbClient(options?: {
  overviewSuffix?: string;
  missingIds?: ReadonlySet<number>;
}): TmdbClient {
  const movies: Array<{ id: number; lang: string }> = [
    { id: 9001, lang: 'hi' },
    { id: 9002, lang: 'en' },
    { id: 9003, lang: 'mr' },
    { id: 9004, lang: 'ta' },
  ];
  const summaries = movies.map((m) => makeSummary(m.id, m.lang));
  const emptyPage = { page: 1, total_pages: 1, total_results: 0, results: [] };

  return {
    getConfiguration: async () => ({
      images: {
        secure_base_url: 'https://image.tmdb.org/t/p/',
        poster_sizes: ['w342', 'w500'],
        backdrop_sizes: ['w780', 'w1280'],
      },
    }),
    getMovieGenres: async () => [{ id: 18, name: 'Drama' }],
    getNowPlayingMovies: async () => ({
      page: 1,
      total_pages: 1,
      total_results: summaries.length,
      results: summaries,
    }),
    getUpcomingMovies: async () => emptyPage,
    getPopularMovies: async () => emptyPage,
    getTopRatedMovies: async () => emptyPage,
    getTrendingMovies: async () => emptyPage,
    discoverMovies: async () => emptyPage,
    getMovieDetails: async (id) => {
      if (options?.missingIds?.has(id)) {
        throw new TmdbNotFoundError(`Missing ${id}`);
      }
      const entry = movies.find((m) => m.id === id) ?? { id, lang: 'en' };
      return makeDetail(id, entry.lang, options?.overviewSuffix);
    },
  };
}

describe('Idempotent catalogue import, partial failure recovery, sync, verification, and booking safety', () => {
  let closeDatabase: (() => Promise<void>) | undefined;
  let database!: PrismaClient;
  let connectionString!: string;
  let adminUserId!: string;
  let customerUserId!: string;
  let adminToken!: string;
  let customerToken!: string;
  const fixedNow = new Date('2026-12-13T10:00:00.000Z');

  beforeAll(async () => {
    const migrated = await startIsolatedCatalogueTestDb();
    database = migrated.database;
    connectionString = migrated.connectionString;
    closeDatabase = migrated.close;

    const admin = await database.user.create({
      data: {
        name: 'Catalogue Admin',
        email: 'cat-admin@example.test',
        passwordHash: 'argon2id-test-hash',
        role: 'ADMIN',
      },
    });
    const customer = await database.user.create({
      data: {
        name: 'Catalogue Customer',
        email: 'cat-customer@example.test',
        passwordHash: 'argon2id-test-hash',
        role: 'CUSTOMER',
      },
    });
    adminUserId = admin.id;
    customerUserId = customer.id;

    const tokens = createJwtService(jwt, () => fixedNow);
    adminToken = await tokens.issue({ id: adminUserId, role: 'ADMIN' });
    customerToken = await tokens.issue({
      id: customerUserId,
      role: 'CUSTOMER',
    });
  });

  afterAll(async () => {
    await closeDatabase?.();
  });

  test('dry-run performs zero DB writes, apply imports idempotently while preserving bookings, and sync preserves admin edits', async () => {
    const client = createMockTmdbClient();

    // 1. Dry-run performs zero database writes
    const dryReport = await runCatalogueImport({
      database,
      connectionString,
      tmdbClient: client,
      moviesTarget: 4,
      demoEventsTarget: 6,
      cities: ['Mumbai', 'Pune'],
      apply: false,
      now: fixedNow,
    });

    expect(dryReport.apply).toBe(false);
    expect(dryReport.plan.proposedInserts).toBeGreaterThanOrEqual(10);
    expect(await database.event.count()).toBe(0);
    expect(await database.venue.count()).toBe(0);
    expect(await database.venueHall.count()).toBe(0);
    expect(await database.eventSeat.count()).toBe(0);

    // 2. Apply small dataset import
    const applyReport = await runCatalogueImport({
      database,
      connectionString,
      tmdbClient: client,
      moviesTarget: 4,
      demoEventsTarget: 6,
      cities: ['Mumbai', 'Pune'],
      apply: true,
      now: fixedNow,
      batchSize: 3,
    });

    expect(applyReport.apply).toBe(true);
    expect(applyReport.applied.insertedEvents).toBeGreaterThanOrEqual(10);
    expect(applyReport.applied.failedBatches).toBe(0);

    const integrity1 = await auditBookingIntegrity(database);
    expect(integrity1.ok).toBe(true);

    const eventsBeforeRerun = await database.event.count();
    const seatsBeforeRerun = await database.eventSeat.count();
    const venuesBeforeRerun = await database.venue.count();

    // 3. Customer reserves an assigned seat on an imported TMDB screening via sandbox checkout
    const assignedMovie = await database.event.findFirstOrThrow({
      where: {
        eventCode: { startsWith: 'DEMO-TMDB-' },
        bookingMode: 'ASSIGNED_SEATING',
        publicationStatus: 'PUBLISHED',
      },
      include: { eventSeats: { take: 1, orderBy: { seatId: 'asc' } } },
    });
    const chosenSeat = assignedMovie.eventSeats[0]!.seatId;

    const app = createApp({ database, jwt, clock: () => fixedNow });
    const holdRes = await request(app)
      .post(`/api/events/${assignedMovie.id}/holds`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ tickets: 1, seatIds: [chosenSeat] });
    expect(holdRes.status).toBe(201);

    const orderRes = await request(app)
      .post('/api/checkout/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        eventId: assignedMovie.id,
        holdId: holdRes.body.hold.id,
        idempotencyKey: 'demo-cat-checkout-1',
        paymentMode: 'SANDBOX_PAYMENT',
      });
    expect(orderRes.status).toBe(201);

    const authPay = await request(app)
      .post(`/api/payments/${orderRes.body.payment.id}/sandbox-authorize`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ outcome: 'SUCCESS' });
    expect(authPay.status).toBe(200);

    const verifyPay = await request(app)
      .post('/api/payments/verify')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        paymentId: orderRes.body.payment.id,
        providerPaymentId: authPay.body.providerPaymentId,
        signature: authPay.body.signature,
      });
    expect(verifyPay.status).toBe(200);
    expect(verifyPay.body.order.status).toBe('CONFIRMED');

    // 4. Re-run import idempotently -> 0 duplicates, preserves existing booking & seats
    const rerunReport = await runCatalogueImport({
      database,
      connectionString,
      tmdbClient: client,
      moviesTarget: 4,
      demoEventsTarget: 6,
      cities: ['Mumbai', 'Pune'],
      apply: true,
      now: fixedNow,
    });
    expect(rerunReport.applied.insertedEvents).toBe(0);
    expect(await database.event.count()).toBe(eventsBeforeRerun);
    expect(await database.eventSeat.count()).toBe(seatsBeforeRerun);
    expect(await database.venue.count()).toBe(venuesBeforeRerun);

    const seatStillBooked = await database.eventSeat.findFirstOrThrow({
      where: { eventId: assignedMovie.id, seatId: chosenSeat },
    });
    expect(seatStillBooked.activeBookingId).not.toBeNull();

    // 5. Admin edits synopsis & ticketPriceMinor via API; sync must preserve admin edits while updating other synced events
    const editRes = await request(app)
      .put(`/api/events/${assignedMovie.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        synopsis:
          'Admin customized editorial note for this premiere screening.',
        ticketPriceMinor: 49_900,
      });
    expect(editRes.status).toBe(200);

    const updatedClient = createMockTmdbClient({
      overviewSuffix: 'Refreshed TMDB overview v2',
      missingIds: new Set([9004]),
    });

    const syncReport = await synchronizeTmdbCatalogue({
      database,
      tmdbClient: updatedClient,
      apply: true,
      now: new Date('2026-12-14T10:00:00.000Z'),
    });

    expect(syncReport.updatedEvents).toBeGreaterThanOrEqual(2);
    expect(syncReport.preservedAdminCustomizations).toBeGreaterThanOrEqual(1);
    expect(syncReport.missingUpstreamIds).toContain(9004);

    const afterSyncAdminEdited = await database.event.findUniqueOrThrow({
      where: { id: assignedMovie.id },
    });
    expect(afterSyncAdminEdited.synopsis).toBe(
      'Admin customized editorial note for this premiere screening.',
    );
    expect(afterSyncAdminEdited.ticketPriceMinor).toBe(49_900);
    // Non-edited field like posterUrl/name remains intact and synced
    expect(afterSyncAdminEdited.name).toContain('Mock Cinema');

    const otherEvent = await database.event.findFirstOrThrow({
      where: {
        id: { not: assignedMovie.id },
        eventCode: { startsWith: 'DEMO-TMDB-9002-' },
      },
    });
    expect(otherEvent.synopsis).toContain('Refreshed TMDB overview v2');

    // 6. Verify catalogue summary & booking integrity
    const verification = await verifyCatalogue(database, fixedNow);
    expect(verification.uniqueTmdbMovieCount).toBe(4);
    expect(verification.demoLiveEventCount).toBe(6);
    expect(verification.totalEventCount).toBe(eventsBeforeRerun);
    expect(verification.duplicateEventCount).toBe(0);
    expect(verification.invalidScheduledDateCount).toBe(0);
    expect(verification.missingArtworkCount).toBe(0);
    expect(verification.bookingIntegrity.ok).toBe(true);
    expect(Object.keys(verification.cityDistribution).sort()).toEqual([
      'Mumbai',
      'Pune',
    ]);
  }, 60_000);

  test('partial batch failure rolls back the failed batch cleanly and allows safe rerun recovery', async () => {
    const client = createMockTmdbClient();

    // Delete existing catalogue events cleanly via test isolation? Let's test on Bengaluru city events!
    let injectedFailOnce = true;
    const partialReport = await runCatalogueImport({
      database,
      connectionString,
      tmdbClient: client,
      moviesTarget: 4,
      demoEventsTarget: 4,
      cities: ['Bengaluru'],
      apply: true,
      now: fixedNow,
      batchSize: 2,
      onBeforeBatchWrite: (batchIndex) => {
        if (batchIndex === 1 && injectedFailOnce) {
          injectedFailOnce = false;
          throw new Error('Simulated transient batch failure');
        }
      },
    });

    expect(partialReport.applied.failedBatches).toBe(1);
    expect(partialReport.applied.insertedEvents).toBeGreaterThanOrEqual(2);
    expect((await auditBookingIntegrity(database)).ok).toBe(true);

    // Rerun recovers remaining missing events without duplicating batch 0
    const recoveryReport = await runCatalogueImport({
      database,
      connectionString,
      tmdbClient: client,
      moviesTarget: 4,
      demoEventsTarget: 4,
      cities: ['Bengaluru'],
      apply: true,
      now: fixedNow,
      batchSize: 2,
    });
    expect(recoveryReport.applied.failedBatches).toBe(0);
    expect(recoveryReport.applied.insertedEvents).toBeGreaterThanOrEqual(2);
    expect((await auditBookingIntegrity(database)).ok).toBe(true);
  }, 60_000);

  test('customer APIs, search filters, seat/showtime endpoints, cancellation restore, and demo payment guard work end-to-end on imported records', async () => {
    const app = createApp({ database, jwt, clock: () => fixedNow });

    // 1. Public & customer discovery endpoints return imported records
    const publicRes = await request(app).get('/api/public/events');
    expect(publicRes.status).toBe(200);
    expect(publicRes.body.events.length).toBeGreaterThanOrEqual(10);

    const puneRes = await request(app).get(
      '/api/public/events/search?city=Pune',
    );
    expect(puneRes.status).toBe(200);
    expect(puneRes.body.events.length).toBeGreaterThanOrEqual(1);
    expect(
      puneRes.body.events.every(
        (event: { city: string | null }) => event.city === 'Pune',
      ),
    ).toBe(true);

    const hindiRes = await request(app)
      .get('/api/events/search?language=Hindi')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(hindiRes.status).toBe(200);
    expect(hindiRes.body.events.length).toBeGreaterThanOrEqual(1);
    expect(
      hindiRes.body.events.every((event: { language: string | null }) =>
        event.language?.includes('Hindi'),
      ),
    ).toBe(true);

    const dramaRes = await request(app)
      .get('/api/events/search?genre=Drama')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(dramaRes.status).toBe(200);
    expect(dramaRes.body.events.length).toBeGreaterThanOrEqual(1);
    expect(
      dramaRes.body.events.every((event: { genre: string | null }) =>
        event.genre?.includes('Drama'),
      ),
    ).toBe(true);

    const managedRes = await request(app)
      .get('/api/events/managed')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(managedRes.status).toBe(200);
    expect(managedRes.body.events.length).toBe(publicRes.body.events.length);

    // 2. Seat map & showtimes reflect persisted 3D venue inventory
    const targetMovie = await database.event.findFirstOrThrow({
      where: {
        eventCode: { startsWith: 'DEMO-TMDB-' },
        bookingMode: 'ASSIGNED_SEATING',
        publicationStatus: 'PUBLISHED',
        seatsAvailable: { gte: 2 },
      },
      include: {
        eventSeats: {
          where: { activeBookingId: null },
          take: 2,
          orderBy: { seatId: 'asc' },
        },
      },
    });
    const seatMapRes = await request(app)
      .get(`/api/events/${targetMovie.id}/seats`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(seatMapRes.status).toBe(200);
    expect(seatMapRes.body.seats.length).toBe(targetMovie.totalCapacity);

    const showtimesRes = await request(app)
      .get(`/api/events/${targetMovie.id}/showtimes`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(showtimesRes.status).toBe(200);
    expect(showtimesRes.body.showtimes.length).toBeGreaterThanOrEqual(1);

    // 3. Cancellation on an imported assigned-seating event restores seat inventory
    const cancelSeatId = targetMovie.eventSeats[0]!.seatId;
    const cancelBookRes = await request(app)
      .post(`/api/events/${targetMovie.id}/book`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ tickets: 1, seatIds: [cancelSeatId] });
    expect(cancelBookRes.status).toBe(201);
    const bookedId = cancelBookRes.body.booking.id as string;

    const afterBook = await database.event.findUniqueOrThrow({
      where: { id: targetMovie.id },
    });
    expect(afterBook.seatsAvailable).toBe(targetMovie.seatsAvailable - 1);

    const cancelRes = await request(app)
      .post(`/api/bookings/${bookedId}/cancel`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({});
    expect(cancelRes.status).toBe(200);

    const afterCancel = await database.event.findUniqueOrThrow({
      where: { id: targetMovie.id },
    });
    expect(afterCancel.seatsAvailable).toBe(targetMovie.seatsAvailable);
    const freedSeat = await database.eventSeat.findFirstOrThrow({
      where: { eventId: targetMovie.id, seatId: cancelSeatId },
    });
    expect(freedSeat.activeBookingId).toBeNull();

    // 4. Non-sandbox payment adapter is blocked on simulated DEMO-* events
    const guardSeatId = targetMovie.eventSeats[1]!.seatId;
    const guardHold = await request(app)
      .post(`/api/events/${targetMovie.id}/holds`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ tickets: 1, seatIds: [guardSeatId] });
    expect(guardHold.status).toBe(201);

    const guardOrder = await request(app)
      .post('/api/checkout/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        eventId: targetMovie.id,
        holdId: guardHold.body.hold.id,
        idempotencyKey: 'demo-cat-live-payment-guard-1',
        paymentMode: 'SANDBOX_PAYMENT',
      });
    expect(guardOrder.status).toBe(201);

    const paymentId = guardOrder.body.payment.id as string;
    const sandboxAuth = await request(app)
      .post(`/api/payments/${paymentId}/sandbox-authorize`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ outcome: 'SUCCESS' });
    expect(sandboxAuth.status).toBe(200);

    await database.payment.update({
      where: { id: paymentId },
      data: { provider: 'LIVE_COMMERCIAL_GATEWAY' },
    });

    const blockedVerify = await request(app)
      .post('/api/payments/verify')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        paymentId,
        providerPaymentId: sandboxAuth.body.providerPaymentId,
        signature: sandboxAuth.body.signature,
      });
    expect(blockedVerify.status).toBe(403);
    expect(blockedVerify.body.error.code).toBe('DEMONSTRATION_PAYMENT_BLOCKED');
  }, 60_000);
});
