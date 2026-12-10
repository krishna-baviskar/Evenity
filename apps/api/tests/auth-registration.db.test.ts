import request from 'supertest';
import { afterAll, beforeAll, expect, test } from 'vitest';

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

test('rejects a case-insensitive duplicate without changing the original account', async () => {
  const api = request(createApp(postgres.database));
  const email = 'duplicate@example.test';
  const password = 'original-passphrase-for-testing';
  await api
    .post('/api/auth/register')
    .send({ name: 'Original', email, password })
    .expect(201);
  const original = await postgres.database.user.findUniqueOrThrow({
    where: { email },
  });

  const response = await api
    .post('/api/auth/register')
    .send({
      name: 'Replacement',
      email: email.toUpperCase(),
      password: 'another-test-passphrase',
    })
    .expect(409);

  expect(response.body).toEqual({
    error: {
      code: 'EMAIL_CONFLICT',
      message: 'An account with this email already exists.',
    },
  });
  const accounts = await postgres.database.user.findMany({
    where: { email: { equals: email, mode: 'insensitive' } },
  });
  expect(accounts).toHaveLength(1);
  const { passwordHash, ...profile } = original;
  expect(
    accounts.map(({ passwordHash: hash, ...account }) => ({
      account,
      sameHash: hash === passwordHash,
    })),
  ).toEqual([{ account: profile, sameHash: true }]);
});
