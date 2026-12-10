import { afterAll, beforeAll, expect, test } from 'vitest';

import { connectTestPostgres, testDatabase } from './test-postgres.ts';

let postgres: Awaited<ReturnType<typeof connectTestPostgres>>;

beforeAll(async () => {
  postgres = await connectTestPostgres();
});

afterAll(async () => {
  await postgres?.close();
});

test('the test role connects to the test database in a read-only transaction', async () => {
  const { client } = postgres;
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
