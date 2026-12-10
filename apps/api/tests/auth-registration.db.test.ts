import request from 'supertest';
import { afterAll, beforeAll, test } from 'vitest';

import { createApp } from '../src/app.ts';
import { createMigratedTestDatabase } from './test-postgres.ts';

let postgres: Awaited<ReturnType<typeof createMigratedTestDatabase>>;

beforeAll(async () => {
  postgres = await createMigratedTestDatabase();
});

afterAll(async () => {
  await postgres?.close();
});

test('registers a customer with valid account details', async () => {
  await request(createApp(postgres.database))
    .post('/api/auth/register')
    .send({
      name: 'Test Customer',
      email: 'customer@example.test',
      password: 'a-passphrase-for-testing',
    })
    .expect(201);
});
