import { verify } from '@node-rs/argon2';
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

test('registers a customer with valid account details', async () => {
  await request(createAuthTestApp(postgres.database))
    .post('/api/auth/register')
    .send({
      name: 'Test Customer',
      email: 'customer@example.test',
      password: 'a-passphrase-for-testing',
    })
    .expect(201);
});

test('rejects a case-insensitive duplicate without changing the original account', async () => {
  const api = request(createAuthTestApp(postgres.database));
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

const valid = {
  name: 'Test Customer',
  email: 'invalid-input@example.test',
  password: 'registration-test-passphrase',
};

test.each([
  ['identical', 'identical@example.test', 'identical@example.test'],
  [
    'with surrounding whitespace',
    'whitespace@example.test',
    '  Whitespace@Example.Test  ',
  ],
])('rejects a duplicate email %s', async (_label, email, duplicate) => {
  const api = request(createAuthTestApp(postgres.database));
  await api
    .post('/api/auth/register')
    .send({ ...valid, email })
    .expect(201);
  await api
    .post('/api/auth/register')
    .send({ ...valid, email: duplicate })
    .expect(409);
  expect(await postgres.database.user.count({ where: { email } })).toBe(1);
});

test('concurrent registrations leave exactly one normalized account', async () => {
  const api = request(createAuthTestApp(postgres.database));
  const emails = [
    'race@example.test',
    'Race@Example.Test',
    '  RACE@example.test  ',
  ];
  const responses = await Promise.all(
    emails.map((email) =>
      api.post('/api/auth/register').send({ ...valid, email }),
    ),
  );
  expect(responses.map((response) => response.status).sort()).toEqual([
    201, 409, 409,
  ]);
  expect(
    await postgres.database.user.count({
      where: { email: { equals: 'race@example.test', mode: 'insensitive' } },
    }),
  ).toBe(1);
});

test.each([
  ['missing name', { name: undefined }],
  ['missing email', { email: undefined }],
  ['missing password', { password: undefined }],
  ['invalid email', { email: 'invalid-address' }],
  ['whitespace-only name', { name: '  ' }],
  ['incorrect types', { name: 42, email: [], password: { value: 'test' } }],
  ['short password', { password: 'short' }],
  ['long name', { name: 'x'.repeat(121) }],
  ['long email', { email: 'x'.repeat(254) + '@example.test' }],
  ['long password', { password: 'x'.repeat(129) }],
  ['unexpected fields', { marketing: true }],
])('rejects %s without writing an account', async (_label, invalid) => {
  const count = await postgres.database.user.count();
  const response = await request(createAuthTestApp(postgres.database))
    .post('/api/auth/register')
    .send({ ...valid, ...invalid })
    .expect(400);
  expect(response.body).toEqual({
    error: {
      code: 'INVALID_INPUT',
      message: 'Provide a valid name, email and password.',
    },
  });
  expect(await postgres.database.user.count()).toBe(count);
});

test.each([
  ['null', 'null', 400, 'INVALID_JSON'],
  ['malformed JSON', '{"password":', 400, 'INVALID_JSON'],
  [
    'oversized JSON',
    JSON.stringify({ ...valid, name: 'x'.repeat(8192) }),
    413,
    'BODY_TOO_LARGE',
  ],
] as const)(
  'rejects a %s body without writing an account',
  async (_label, body, status, code) => {
    const count = await postgres.database.user.count();
    const response = await request(createAuthTestApp(postgres.database))
      .post('/api/auth/register')
      .type('json')
      .send(body)
      .expect(status);
    expect(response.body.error.code).toBe(code);
    expect(response.text.includes(valid.password)).toBe(false);
    expect(await postgres.database.user.count()).toBe(count);
  },
);

test('public registration rejects a supplied administrator role', async () => {
  const email = 'self-appointed-admin@example.test';
  const response = await request(createAuthTestApp(postgres.database))
    .post('/api/auth/register')
    .send({ ...valid, email, role: 'ADMIN' })
    .expect(400);
  expect(response.body.error.code).toBe('INVALID_INPUT');
  expect(response.text.includes(valid.password)).toBe(false);
  expect(
    await postgres.database.user.findUnique({ where: { email } }),
  ).toBeNull();
});

test('persists a trimmed customer profile and independently salted Argon2id hashes', async () => {
  const api = request(createAuthTestApp(postgres.database));
  const password = '  Password with spaces 🔐  ';
  const first = await api
    .post('/api/auth/register')
    .send({
      name: '  Trimmed Customer  ',
      email: '  Hash.One@Example.Test  ',
      password,
    })
    .expect(201);
  const second = await api
    .post('/api/auth/register')
    .send({ ...valid, email: 'hash.two@example.test', password })
    .expect(201);
  const stored = await postgres.database.user.findUniqueOrThrow({
    where: { email: 'hash.one@example.test' },
  });
  const other = await postgres.database.user.findUniqueOrThrow({
    where: { email: 'hash.two@example.test' },
  });

  expect(Object.keys(first.body)).toEqual(['user']);
  expect(Object.keys(first.body.user).sort()).toEqual([
    'email',
    'id',
    'name',
    'role',
  ]);
  expect(first.body.user).toEqual({
    id: stored.id,
    name: 'Trimmed Customer',
    email: stored.email,
    role: 'CUSTOMER',
  });
  expect(stored.name).toBe('Trimmed Customer');
  expect(stored.role).toBe('CUSTOMER');
  if (!stored.passwordHash || !other.passwordHash) {
    throw new Error('Expected passwordHash');
  }
  expect(stored.passwordHash.startsWith('$argon2id$')).toBe(true);
  expect(stored.passwordHash === password).toBe(false);
  expect(await verify(stored.passwordHash, password)).toBe(true);
  expect(await verify(stored.passwordHash, password.trim())).toBe(false);
  expect(
    stored.passwordHash.split('$').at(-2) ===
      other.passwordHash.split('$').at(-2),
  ).toBe(false);
  expect(
    first.text.includes(password) || first.text.includes(stored.passwordHash),
  ).toBe(false);
  expect(
    second.text.includes(password) || second.text.includes(other.passwordHash),
  ).toBe(false);
  const conflict = await api
    .post('/api/auth/register')
    .send({ ...valid, email: stored.email, password })
    .expect(409);
  expect(
    conflict.text.includes(password) ||
      conflict.text.includes(stored.passwordHash),
  ).toBe(false);
});
