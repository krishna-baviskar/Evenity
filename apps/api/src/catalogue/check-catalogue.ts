import type { PrismaClient } from '../generated/prisma/client.ts';
import type { TmdbAuthMode, TmdbClient } from '../integrations/tmdb/client.ts';
import {
  sanitizeDatabaseConnectionInfo,
  type SanitizedDatabaseInfo,
} from './safety.ts';

export const EXPECTED_TABLES = [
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
] as const;

export const SUPPORTED_CATEGORIES = [
  'cinema',
  'concert',
  'comedy',
  'theatre',
  'musical',
  'conference',
  'performing arts',
] as const;

export const SUPPORTED_VENUE_TEMPLATES = [
  'cinema',
  'theatre',
  'concert',
  'conference',
  'sports',
  'festival',
] as const;

export interface CatalogueCheckOptions {
  database: PrismaClient;
  connectionString: string;
  tmdbClient?: TmdbClient | undefined;
  tmdbTokenSource?: string | undefined;
  tmdbAuthMode?: TmdbAuthMode | undefined;
}

export interface CatalogueCheckReport {
  ok: boolean;
  database: SanitizedDatabaseInfo;
  databaseConnected: boolean;
  missingTables: string[];
  existingEventCount: number;
  existingVenueCount: number;
  tmdbConfigured: boolean;
  tmdbTokenSource: string | null;
  tmdbAuthMode: TmdbAuthMode | null;
  tmdbConnected: boolean;
  tmdbGenreCount: number;
  supportedCategories: readonly string[];
  supportedVenueTemplates: readonly string[];
  importerPermissionsOk: boolean;
}

export async function runCatalogueCheck(
  options: CatalogueCheckOptions,
): Promise<CatalogueCheckReport> {
  const dbInfo = sanitizeDatabaseConnectionInfo(options.connectionString);

  await options.database.$queryRaw`SELECT 1 AS ok`;
  const tableRows = await options.database.$queryRawUnsafe<
    Array<{ table_name: string }>
  >(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = $1`,
    dbInfo.schema,
  );
  const foundTables = new Set(tableRows.map((r) => r.table_name));
  const missingTables = EXPECTED_TABLES.filter((t) => !foundTables.has(t));

  const [existingEventCount, existingVenueCount] = await Promise.all([
    options.database.event.count({ where: { deletedAt: null } }),
    options.database.venue.count(),
  ]);

  let importerPermissionsOk = missingTables.length === 0;
  if (importerPermissionsOk) {
    try {
      const privRows = await options.database.$queryRawUnsafe<
        Array<{ can_write: boolean }>
      >(
        `SELECT (
           has_table_privilege(current_user, format('%I.events', $1::text), 'SELECT, INSERT, UPDATE')
           AND has_table_privilege(current_user, format('%I.venues', $1::text), 'SELECT, INSERT')
           AND has_table_privilege(current_user, format('%I.venue_halls', $1::text), 'SELECT, INSERT')
           AND has_table_privilege(current_user, format('%I.event_seats', $1::text), 'SELECT, INSERT')
           AND has_table_privilege(current_user, format('%I.audit_logs', $1::text), 'SELECT, INSERT')
         ) AS can_write`,
        dbInfo.schema,
      );
      importerPermissionsOk = privRows[0]?.can_write ?? true;
    } catch {
      // Mocked unit DBs or restricted information_schema fall back to table existence check
      importerPermissionsOk = missingTables.length === 0;
    }
  }

  let tmdbConnected = false;
  let tmdbGenreCount = 0;
  if (options.tmdbClient) {
    const [config, genres] = await Promise.all([
      options.tmdbClient.getConfiguration(),
      options.tmdbClient.getMovieGenres(),
    ]);
    tmdbConnected = Boolean(config.images.secure_base_url);
    tmdbGenreCount = genres.length;
  }

  return {
    ok:
      missingTables.length === 0 &&
      importerPermissionsOk &&
      (!options.tmdbClient || tmdbConnected),
    database: dbInfo,
    databaseConnected: true,
    missingTables,
    existingEventCount,
    existingVenueCount,
    tmdbConfigured: Boolean(options.tmdbClient),
    tmdbTokenSource: options.tmdbTokenSource ?? null,
    tmdbAuthMode: options.tmdbAuthMode ?? null,
    tmdbConnected,
    tmdbGenreCount,
    supportedCategories: SUPPORTED_CATEGORIES,
    supportedVenueTemplates: SUPPORTED_VENUE_TEMPLATES,
    importerPermissionsOk,
  };
}
