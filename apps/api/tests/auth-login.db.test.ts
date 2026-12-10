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

test('unknown accounts and wrong passwords receive the same credential error', async () => {
  const api = request(createAuthTestApp(postgres.database));
  const email = 'bad.credentials@example.test';
  const password = 'credentials-test-passphrase';
  await api
    .post('/api/auth/register')
    .send({ name: 'Credential Fixture', email, password })
    .expect(201);
  const { passwordHash } = await postgres.database.user.findUniqueOrThrow({
    where: { email },
  });
  const wrongPassword = 'incorrect-passphrase';
  const wrong = await api
    .post('/api/auth/login')
    .send({ email, password: wrongPassword })
    .expect(401);
  const missing = await api
    .post('/api/auth/login')
    .send({ email: 'unknown@example.test', password: wrongPassword })
    .expect(401);
  expect(wrong.body).toEqual({
    error: {
      code: 'INVALID_CREDENTIALS',
      message: 'Invalid email or password.',
    },
  });
  expect(missing.body).toEqual(wrong.body);
  for (const response of [wrong, missing]) {
    expect(
      response.text.includes(passwordHash) ||
        response.text.includes(wrongPassword),
    ).toBe(false);
  }
});

test.each([
  ['missing email', { email: undefined }],
  ['missing password', { password: undefined }],
  ['invalid email', { email: 'invalid-email' }],
  ['incorrect types', { email: 3, password: [] }],
  ['unexpected fields', { role: 'ADMIN' }],
])('rejects login with %s', async (_label, invalid) => {
  const response = await request(createAuthTestApp(postgres.database))
    .post('/api/auth/login')
    .send({
      email: 'customer@example.test',
      password: 'login-fixture-passphrase',
      ...invalid,
    })
    .expect(400);
  expect(response.body).toEqual({
    error: {
      code: 'INVALID_INPUT',
      message: 'Provide a valid email and password.',
    },
  });
});

test.each([
  ['malformed', '{"password":', 400, 'INVALID_JSON'],
  [
    'oversized',
    JSON.stringify({ password: 'x'.repeat(8192) }),
    413,
    'BODY_TOO_LARGE',
  ],
] as const)('rejects a %s login body', async (_label, body, status, code) => {
  const response = await request(createAuthTestApp(postgres.database))
    .post('/api/auth/login')
    .type('json')
    .send(body)
    .expect(status);
  expect(response.body.error.code).toBe(code);
});
