import { PrismaPg } from '@prisma/adapter-pg';
import type { ClientBase } from 'pg';

import { PrismaClient } from './generated/prisma/client.ts';

export function createDatabase(connectionString: string): PrismaClient {
  const url = URL.parse(connectionString);
  if (
    !url ||
    (url.protocol !== 'postgresql:' && url.protocol !== 'postgres:')
  ) {
    throw new Error('DATABASE_URL must be a PostgreSQL URL.');
  }

  const schema = url.searchParams.get('schema') ?? 'public';
  // Keep row-lock SQL and Prisma's schema-qualified writes on the same tables.
  const pool = {
    connectionString,
    onConnect: (client: ClientBase) =>
      client.query(
        "SELECT pg_catalog.set_config('search_path', pg_catalog.quote_ident($1) || ', pg_temp', false)",
        [schema],
      ),
  };
  return new PrismaClient({
    adapter: new PrismaPg(pool, { schema }),
  });
}
