import { describe, expect, test } from 'vitest';

import {
  parseImportArgs,
  parseSyncArgs,
  renderImportHelp,
} from '../src/catalogue/cli-args.ts';
import {
  resolveProductionDatabaseUrl,
  sanitizeDatabaseConnectionInfo,
} from '../src/catalogue/safety.ts';
import { runCatalogueCheck } from '../src/catalogue/check-catalogue.ts';
import type { TmdbClient } from '../src/integrations/tmdb/client.ts';
import type { PrismaClient } from '../src/generated/prisma/client.ts';

describe('Production database safety and sanitized connection parsing', () => {
  test('extracts sanitized host, database, and schema without exposing credentials', () => {
    const info = sanitizeDatabaseConnectionInfo(
      'postgresql://user_secret:super_secret_pw@ep-example.aws.neon.tech:5432/neondb?sslmode=require&schema=public',
    );
    expect(info).toEqual({
      hostname: 'ep-example.aws.neon.tech',
      database: 'neondb',
      schema: 'public',
      isLocalLoopback: false,
    });
    expect(JSON.stringify(info)).not.toContain('super_secret_pw');
    expect(JSON.stringify(info)).not.toContain('user_secret');
  });

  test('blocks TEST_DATABASE_URL and evenity_test from production catalogue commands', () => {
    expect(() =>
      resolveProductionDatabaseUrl({
        DATABASE_URL:
          'postgresql://evenity_test:pwd@127.0.0.1:5433/evenity_test',
      }),
    ).toThrow(/evenity_test|TEST_DATABASE_URL/);

    expect(() =>
      resolveProductionDatabaseUrl({
        DATABASE_URL: 'postgresql://u:p@127.0.0.1:5432/evenity_dev',
        TEST_DATABASE_URL: 'postgresql://u:p@127.0.0.1:5432/evenity_dev',
      }),
    ).toThrow(/TEST_DATABASE_URL/);

    expect(
      resolveProductionDatabaseUrl({
        DATABASE_URL: 'postgresql://u:p@127.0.0.1:5432/evenity_dev',
        TEST_DATABASE_URL:
          'postgresql://evenity_test:p@127.0.0.1:5433/evenity_test',
      }),
    ).toBe('postgresql://u:p@127.0.0.1:5432/evenity_dev');
  });
});

describe('CLI argument parsing and help output', () => {
  test('parses supported import flags, defaults to dry-run, and rejects conflicting flags', () => {
    const defaults = parseImportArgs([]);
    expect(defaults).toEqual({
      help: false,
      movies: 200,
      demoEvents: 160,
      region: 'IN',
      cities: undefined,
      rollPastScreenings: false,
      apply: false,
    });

    const custom = parseImportArgs([
      '--movies',
      '50',
      '--demo-events',
      '40',
      '--region',
      'IN',
      '--cities',
      'Mumbai,Pune',
      '--apply',
    ]);
    expect(custom).toEqual({
      help: false,
      movies: 50,
      demoEvents: 40,
      region: 'IN',
      cities: ['Mumbai', 'Pune'],
      rollPastScreenings: false,
      apply: true,
    });

    const limited = parseImportArgs(['--limit', '10', '--dry-run']);
    expect(limited.movies).toBe(10);
    expect(limited.demoEvents).toBe(10);
    expect(limited.apply).toBe(false);

    expect(parseImportArgs(['--help']).help).toBe(true);
    expect(renderImportHelp()).toContain('--movies');
    expect(renderImportHelp()).toContain('--apply');
    expect(renderImportHelp()).toContain('--dry-run');

    expect(() => parseImportArgs(['--dry-run', '--apply'])).toThrow();
    expect(() => parseImportArgs(['--unknown-flag'])).toThrow();
  });

  test('parses sync flags safely', () => {
    expect(parseSyncArgs([])).toEqual({
      help: false,
      limit: undefined,
      apply: false,
    });
    expect(parseSyncArgs(['--limit', '25', '--apply'])).toEqual({
      help: false,
      limit: 25,
      apply: true,
    });
    expect(() => parseSyncArgs(['--dry-run', '--apply'])).toThrow();
  });
});

describe('Catalogue readiness preflight check', () => {
  test('verifies DB schema compatibility, TMDB auth, categories, and venue templates with sanitized reporting', async () => {
    const expectedTables = [
      'audit_logs',
      'booking_seats',
      'bookings',
      'commercial_order_addons',
      'commercial_orders',
      'coupon_redemptions',
      'coupons',
      'event_seats',
      'events',
      'favourites',
      'food_products',
      'issued_tickets',
      'notifications',
      'payment_webhook_events',
      'payments',
      'refunds',
      'reviews',
      'seat_hold_items',
      'seat_holds',
      'ticket_check_ins',
      'users',
      'venue_halls',
      'venues',
    ];

    const fakeDb = {
      $queryRaw: async () => [{ ok: 1 }],
      $queryRawUnsafe: async () =>
        expectedTables.map((table_name) => ({ table_name })),
      event: { count: async () => 0 },
      venue: { count: async () => 0 },
    } as unknown as PrismaClient;

    const fakeTmdb: TmdbClient = {
      getConfiguration: async () => ({
        images: {
          secure_base_url: 'https://image.tmdb.org/t/p/',
          poster_sizes: ['w500'],
          backdrop_sizes: ['w1280'],
        },
      }),
      getMovieGenres: async () => [{ id: 18, name: 'Drama' }],
      getNowPlayingMovies: async () => ({
        page: 1,
        total_pages: 1,
        total_results: 0,
        results: [],
      }),
      getUpcomingMovies: async () => ({
        page: 1,
        total_pages: 1,
        total_results: 0,
        results: [],
      }),
      getPopularMovies: async () => ({
        page: 1,
        total_pages: 1,
        total_results: 0,
        results: [],
      }),
      getTopRatedMovies: async () => ({
        page: 1,
        total_pages: 1,
        total_results: 0,
        results: [],
      }),
      getTrendingMovies: async () => ({
        page: 1,
        total_pages: 1,
        total_results: 0,
        results: [],
      }),
      discoverMovies: async () => ({
        page: 1,
        total_pages: 1,
        total_results: 0,
        results: [],
      }),
      getMovieDetails: async () => {
        throw new Error('unused');
      },
    };

    const report = await runCatalogueCheck({
      database: fakeDb,
      connectionString:
        'postgresql://secret_user:secret_pass@ep-demo.aws.neon.tech/neondb?schema=public',
      tmdbClient: fakeTmdb,
      tmdbTokenSource: 'TMDB_API_TOKEN',
      tmdbAuthMode: 'bearer',
    });

    expect(report.ok).toBe(true);
    expect(report.database.hostname).toBe('ep-demo.aws.neon.tech');
    expect(report.missingTables).toEqual([]);
    expect(report.tmdbConnected).toBe(true);
    expect(report.supportedCategories).toContain('cinema');
    expect(report.supportedVenueTemplates).toContain('cinema');
    expect(JSON.stringify(report)).not.toContain('secret_pass');
  });
});
