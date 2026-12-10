import { PrismaPg } from '@prisma/adapter-pg';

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
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString }, { schema }),
  });
}
