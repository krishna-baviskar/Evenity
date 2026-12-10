import request from 'supertest';
import { afterAll, beforeAll, expect, test } from 'vitest';

import { createAuthTestApp } from './test-auth.ts';
import { createMigratedTestDatabase } from './test-postgres.ts';

let postgres: Awaited<ReturnType<typeof createMigratedTestDatabase>>;

beforeAll(async () => {
  postgres = await createMigratedTestDatabase();
});

afterAll(async () => {
  await postgres?.close();
});

test('returns a signed token and the public profile for a registered customer', async () => {
  const api = request(createAuthTestApp(postgres.database));
  const credentials = {
    email: 'login.customer@example.test',
    password: 'login-fixture-passphrase',
  };
  const registered = await api
    .post('/api/auth/register')
    .send({ name: 'Login Customer', ...credentials })
    .expect(201);

  const response = await api
    .post('/api/auth/login')
    .send({ ...credentials, email: '  LOGIN.Customer@Example.Test  ' })
    .expect(200);

  expect(Object.keys(response.body).sort()).toEqual(['token', 'user']);
  expect(response.body.user).toEqual(registered.body.user);
  expect(
    typeof response.body.token === 'string' &&
      /^[\w-]+\.[\w-]+\.[\w-]+$/.test(response.body.token),
  ).toBe(true);
  const stored = await postgres.database.user.findUniqueOrThrow({
    where: { email: credentials.email },
  });
  expect(
    response.text.includes(credentials.password) ||
      response.text.includes(stored.passwordHash),
  ).toBe(false);
});
