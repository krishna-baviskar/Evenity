import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { Client } from 'pg';

import { createDatabase } from '../src/database.ts';
import type { PrismaClient } from '../src/generated/prisma/client.ts';

const execFileAsync = promisify(execFile);
export const testDatabase = 'evenity_test';

export async function connectTestPostgres() {
  const configuredUrl = process.env.TEST_DATABASE_URL;
  const container =
    configuredUrl === undefined
      ? await new PostgreSqlContainer('postgres:18')
          .withDatabase(testDatabase)
          .withUsername(testDatabase)
          .start()
      : undefined;
  let client: Client | undefined;

  async function close() {
    try {
      await client?.end();
    } finally {
      await container?.stop();
    }
  }

  try {
    const url = URL.parse(configuredUrl ?? container?.getConnectionUri() ?? '');
    if (
      !url ||
      url.protocol !== 'postgresql:' ||
      !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
      url.username !== testDatabase ||
      url.pathname !== `/${testDatabase}` ||
      url.search ||
      url.hash
    ) {
      throw new Error(
        'TEST_DATABASE_URL must point to a loopback PostgreSQL evenity_test database using role evenity_test.',
      );
    }

    client = new Client({
      connectionString: url.toString(),
      connectionTimeoutMillis: 5_000,
    });
    await client.connect();
    const { rows } = await client.query<{ database: string; role: string }>(
      'SELECT current_database() AS database, current_user AS role',
    );
    const identity = rows[0];
    if (identity?.database !== testDatabase || identity.role !== testDatabase) {
      throw new Error(
        'The PostgreSQL connection must use the evenity_test database and role.',
      );
    }

    return { client, url, close };
  } catch (error) {
    await close();
    throw error;
  }
}

export async function createMigratedTestDatabase() {
  const postgres = await connectTestPostgres();
  const schema = `test_${randomUUID().replaceAll('-', '')}`;
  let schemaCreated = false;
  let database: PrismaClient | undefined;

  async function close() {
    try {
      await database?.$disconnect();
    } finally {
      try {
        if (schemaCreated)
          await postgres.client.query(`DROP SCHEMA "${schema}" CASCADE`);
      } finally {
        await postgres.close();
      }
    }
  }

  try {
    await postgres.client.query(`CREATE SCHEMA "${schema}"`);
    schemaCreated = true;
    const migrationUrl = new URL(postgres.url);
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
  } catch (error) {
    await close();
    throw error;
  }
}
