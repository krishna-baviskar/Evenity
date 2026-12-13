import { createHash } from 'node:crypto';

export interface SanitizedDatabaseInfo {
  hostname: string;
  database: string;
  schema: string;
  isLocalLoopback: boolean;
}

export function sanitizeDatabaseConnectionInfo(
  connectionString: string,
): SanitizedDatabaseInfo {
  const parsed = URL.parse(connectionString);
  if (
    !parsed ||
    (parsed.protocol !== 'postgresql:' && parsed.protocol !== 'postgres:')
  ) {
    throw new Error(
      'DATABASE_URL must be a valid PostgreSQL connection string.',
    );
  }

  const hostname = parsed.hostname;
  const database = parsed.pathname.replace(/^\/+/, '') || '(default)';
  const schema = parsed.searchParams.get('schema') || 'public';
  const isLocalLoopback = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(
    hostname.toLowerCase(),
  );

  return {
    hostname,
    database,
    schema,
    isLocalLoopback,
  };
}

export function resolveProductionDatabaseUrl(
  env: Readonly<Record<string, string | undefined>>,
): string {
  const dbUrl = env.DATABASE_URL?.trim();
  if (!dbUrl) {
    throw new Error('DATABASE_URL is required.');
  }
  const testUrl = env.TEST_DATABASE_URL?.trim();
  if (testUrl && dbUrl === testUrl) {
    throw new Error(
      'Refusing to run catalogue command when DATABASE_URL matches TEST_DATABASE_URL.',
    );
  }
  const info = sanitizeDatabaseConnectionInfo(dbUrl);
  if (info.database === 'evenity_test') {
    throw new Error(
      'Refusing to use TEST_DATABASE_URL / evenity_test for catalogue management commands.',
    );
  }
  return dbUrl;
}

export const SYNCABLE_EVENT_FIELDS = [
  'name',
  'synopsis',
  'posterUrl',
  'bannerUrl',
  'trailerUrl',
  'genre',
  'language',
  'performer',
  'durationMinutes',
  'ageGuidance',
] as const;

export type SyncableEventField = (typeof SYNCABLE_EVENT_FIELDS)[number];
export type EventFieldHashes = Record<SyncableEventField, string>;

export function hashFieldValue(
  value: string | number | null | undefined,
): string {
  const normalized =
    value === null || value === undefined ? '<NULL>' : String(value);
  return createHash('sha256').update(normalized).digest('hex').slice(0, 16);
}

export function computeEventMetadataHashes(
  event: Partial<
    Record<SyncableEventField, string | number | null | undefined>
  >,
): EventFieldHashes {
  return {
    name: hashFieldValue(event.name),
    synopsis: hashFieldValue(event.synopsis),
    posterUrl: hashFieldValue(event.posterUrl),
    bannerUrl: hashFieldValue(event.bannerUrl),
    trailerUrl: hashFieldValue(event.trailerUrl),
    genre: hashFieldValue(event.genre),
    language: hashFieldValue(event.language),
    performer: hashFieldValue(event.performer),
    durationMinutes: hashFieldValue(event.durationMinutes),
    ageGuidance: hashFieldValue(event.ageGuidance),
  };
}
