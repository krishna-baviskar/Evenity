import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import { Client } from 'pg';
import { afterAll, beforeAll, expect, test } from 'vitest';

const testDatabase = 'evenity_test';
let container: StartedPostgreSqlContainer | undefined;
let client: Client | undefined;

beforeAll(async () => {
  let connectionString = process.env.TEST_DATABASE_URL;

  if (connectionString === undefined) {
    container = await new PostgreSqlContainer('postgres:18')
      .withDatabase(testDatabase)
      .withUsername(testDatabase)
      .start();
    connectionString = container.getConnectionUri();
  } else {
    const url = new URL(connectionString);
    const loopbackHosts = ['localhost', '127.0.0.1', '[::1]'];
    if (
      url.protocol !== 'postgresql:' ||
      !loopbackHosts.includes(url.hostname) ||
      url.username !== testDatabase ||
      url.pathname !== `/${testDatabase}` ||
      url.search ||
      url.hash
    ) {
      throw new Error(
        'TEST_DATABASE_URL must point to a loopback PostgreSQL evenity_test database using role evenity_test.',
      );
    }
  }

  client = new Client({ connectionString, connectionTimeoutMillis: 5_000 });
  await client.connect();
});

afterAll(async () => {
  try {
    await client?.end();
  } finally {
    await container?.stop();
  }
});

test('the test role connects to the test database in a read-only transaction', async () => {
  if (!client)
    throw new Error('Test PostgreSQL client has not been initialized.');

  await client.query('BEGIN READ ONLY');
  try {
    const result = await client.query(`
      SELECT current_database() AS database,
             current_user AS role,
             current_setting('transaction_read_only') AS read_only
    `);
    expect(result.rows).toEqual([
      { database: testDatabase, role: testDatabase, read_only: 'on' },
    ]);
  } finally {
    await client.query('ROLLBACK');
  }
});
