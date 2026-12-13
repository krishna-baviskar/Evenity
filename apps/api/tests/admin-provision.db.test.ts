import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { verify } from '@node-rs/argon2';
import express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, expect, test } from 'vitest';

import { createApp } from '../src/app.ts';
import { createAuthentication, requireRoles } from '../src/auth/access.ts';
import { createJwtService } from '../src/auth/tokens.ts';
import { findUserIdentity } from '../src/auth/user-repository.ts';
import { handleApiError } from '../src/http/errors.ts';
import { createAuthTestApp, testClock, testJwt } from './test-auth.ts';
import { createMigratedTestDatabase } from './test-postgres.ts';

let postgres: Awaited<ReturnType<typeof createMigratedTestDatabase>>;
const run = promisify(execFile);
const password = '  Operator fixture passphrase 🔐  ';
const workspace = fileURLToPath(new URL('../../../', import.meta.url));

beforeAll(async () => {
  postgres = await createMigratedTestDatabase();
});

afterAll(async () => {
  await postgres?.close();
});

async function provision(email: string, credential = password) {
  try {
    const { stdout, stderr } = await run(
      process.execPath,
      ['--run', 'admin:provision', '--', 'Operator Fixture', email],
      {
        cwd: workspace,
        env: {
          ...process.env,
          DATABASE_URL: postgres.connectionString,
          EVENITY_ADMIN_PASSWORD: credential,
        },
        timeout: 20_000,
      },
    );
    return { code: 0, output: stdout + stderr };
  } catch (error) {
    if (
      error instanceof Error &&
      'code' in error &&
      typeof error.code === 'number'
    ) {
      const stdout =
        'stdout' in error && typeof error.stdout === 'string'
          ? error.stdout
          : '';
      const stderr =
        'stderr' in error && typeof error.stderr === 'string'
          ? error.stderr
          : '';
      return { code: error.code, output: stdout + stderr };
    }
    throw error;
  }
}

test('the operator command provisions a normalized administrator with an Argon2id hash', async () => {
  const result = await provision('  Operator@Example.Test  ');
  expect(result.code).toBe(0);
  expect(result.output.includes(password)).toBe(false);

  const account = await postgres.database.user.findUniqueOrThrow({
    where: { email: 'operator@example.test' },
  });
  expect(account.name).toBe('Operator Fixture');
  expect(account.role).toBe('ADMIN');
  if (!account.passwordHash) throw new Error('Expected passwordHash');
  expect(account.passwordHash.startsWith('$argon2id$')).toBe(true);
  expect(await verify(account.passwordHash, password)).toBe(true);
  expect(result.output.includes(account.passwordHash)).toBe(false);
}, 25_000);

test('a repeat invocation reports a normalized-email conflict and leaves the administrator intact', async () => {
  const email = 'repeat.operator@example.test';
  expect((await provision(email)).code).toBe(0);
  const original = await postgres.database.user.findUniqueOrThrow({
    where: { email },
  });
  const result = await provision(
    '  REPEAT.OPERATOR@EXAMPLE.TEST  ',
    'alternate-fixture-passphrase',
  );
  expect(result.code).toBe(1);
  expect(result.output.includes('An account already uses that email.')).toBe(
    true,
  );
  const current = await postgres.database.user.findUniqueOrThrow({
    where: { email },
  });
  expect(current.id).toBe(original.id);
  expect(current.role).toBe('ADMIN');
  expect(current.updatedAt).toEqual(original.updatedAt);
  expect(current.passwordHash === original.passwordHash).toBe(true);
}, 25_000);

test('provisioning an existing customer does not promote or replace the account', async () => {
  const email = 'operator.conflict@example.test';
  await request(createAuthTestApp(postgres.database))
    .post('/api/auth/register')
    .send({ name: 'Original Customer', email, password })
    .expect(201);
  const original = await postgres.database.user.findUniqueOrThrow({
    where: { email },
  });
  const result = await provision(email.toUpperCase());
  expect(result.code).toBe(1);
  expect(result.output.includes('An account already uses that email.')).toBe(
    true,
  );
  const current = await postgres.database.user.findUniqueOrThrow({
    where: { email },
  });
  expect(current.id).toBe(original.id);
  expect(current.role).toBe('CUSTOMER');
  expect(current.name).toBe('Original Customer');
  expect(current.passwordHash === original.passwordHash).toBe(true);
  expect(await postgres.database.user.count({ where: { email } })).toBe(1);
}, 25_000);

test('invalid operator credentials fail without storing an account or printing the password', async () => {
  const email = 'invalid.operator@example.test';
  const rejected = 'too-short';
  const result = await provision(email, rejected);
  expect(result.code).toBe(1);
  expect(result.output.includes('EVENITY_ADMIN_PASSWORD')).toBe(true);
  expect(result.output.includes(rejected)).toBe(false);
  expect(
    await postgres.database.user.findUnique({ where: { email } }),
  ).toBeNull();
}, 25_000);

test('the customer and operator workflow uses live PostgreSQL identities on protected test routes', async () => {
  let clock = testClock();
  const now = () => clock;
  const database = postgres.database;
  const api = request(createApp({ database, jwt: testJwt, clock: now }));
  const tokens = createJwtService(testJwt, now);
  const protectedApp = express();
  const authenticate = createAuthentication(tokens.verify, (id) =>
    findUserIdentity(database, id),
  );
  protectedApp.get('/protected', authenticate, (req, res) =>
    res.json(req.auth),
  );
  protectedApp.post(
    '/admin-only',
    authenticate,
    requireRoles('ADMIN'),
    (_req, res) => res.sendStatus(204),
  );
  protectedApp.use(handleApiError);
  const protectedApi = request(protectedApp);

  const email = 'workflow.customer@example.test';
  const registration = { name: 'Workflow Customer', email, password };
  const created = await api
    .post('/api/auth/register')
    .send(registration)
    .expect(201);
  expect(
    await database.user.count({ where: { id: created.body.user.id } }),
  ).toBe(1);
  await api.post('/api/auth/register').send(registration).expect(409);
  const login = await api
    .post('/api/auth/login')
    .send({ email, password })
    .expect(200);
  const customerHeader = 'Bearer ' + login.body.token;
  const identity = await tokens.verify(login.body.token);
  expect(identity).toEqual({ id: created.body.user.id, role: 'CUSTOMER' });
  await protectedApi
    .get('/protected')
    .set('Authorization', customerHeader)
    .expect(200);
  await protectedApi
    .get('/protected')
    .set('Authorization', 'Bearer malformed')
    .expect(401);
  await protectedApi
    .post('/admin-only')
    .set('Authorization', customerHeader)
    .expect(403);
  clock = new Date(clock.getTime() + testJwt.lifetimeSeconds * 1000);
  await protectedApi
    .get('/protected')
    .set('Authorization', customerHeader)
    .expect(401);

  const adminEmail = 'workflow.operator@example.test';
  expect((await provision(adminEmail)).code).toBe(0);
  const adminLogin = await api
    .post('/api/auth/login')
    .send({ email: adminEmail, password })
    .expect(200);
  expect(adminLogin.body.user.role).toBe('ADMIN');
  await protectedApi
    .post('/admin-only')
    .set('Authorization', 'Bearer ' + adminLogin.body.token)
    .expect(204);
}, 25_000);
