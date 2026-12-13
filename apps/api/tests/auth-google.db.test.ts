import request from 'supertest';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';

import { createApp } from '../src/app.ts';
import { InvalidGoogleCredential } from '../src/auth/errors.ts';
import type {
  GoogleIdTokenClaims,
  GoogleIdTokenVerifier,
} from '../src/auth/google.ts';
import { provisionAdministrator } from '../src/auth/provision-admin.ts';
import { createJwtService } from '../src/auth/tokens.ts';
import { createUser } from '../src/auth/user-repository.ts';
import type { PrismaClient } from '../src/generated/prisma/client.ts';
import { testJwt } from './test-auth.ts';
import { createMigratedTestDatabase } from './test-postgres.ts';

const TEST_GOOGLE_CLIENT_ID = '987654321-test.apps.googleusercontent.com';

function createMockGoogleVerifier(): {
  verifier: GoogleIdTokenVerifier;
  tokens: Map<string, GoogleIdTokenClaims | Error>;
} {
  const tokens = new Map<string, GoogleIdTokenClaims | Error>();
  const verifier: GoogleIdTokenVerifier = async (credential) => {
    const entry = tokens.get(credential);
    if (!entry) {
      throw new InvalidGoogleCredential('Unrecognized test token.');
    }
    if (entry instanceof Error) {
      throw entry;
    }
    return entry;
  };
  return { verifier, tokens };
}

describe('Continue with Google authentication HTTP and PostgreSQL integration', () => {
  let closeDatabase: (() => Promise<void>) | undefined;
  let database!: PrismaClient;
  let now = new Date('2026-12-13T12:30:00.000Z');
  const clock = () => now;

  beforeAll(async () => {
    const migrated = await createMigratedTestDatabase();
    database = migrated.database;
    closeDatabase = migrated.close;
  });

  afterAll(async () => {
    await closeDatabase?.();
  });

  async function issueChallenge(api: ReturnType<typeof request>) {
    const res = await api
      .post('/api/auth/google/challenge')
      .send({})
      .expect(201);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.challengeId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
    expect(typeof res.body.nonce).toBe('string');
    expect(res.body.nonce.length).toBeGreaterThanOrEqual(24);
    return res.body as {
      challengeId: string;
      nonce: string;
      expiresAt: string;
    };
  }

  test('returns 503 when Google Sign-In is not configured while preserving email/password auth', async () => {
    const app = createApp({ database, jwt: testJwt, clock });
    const api = request(app);

    const challengeErr = await api
      .post('/api/auth/google/challenge')
      .send({})
      .expect(503);
    expect(challengeErr.body.error.code).toBe('GOOGLE_AUTH_NOT_CONFIGURED');

    const reg = await api
      .post('/api/auth/register')
      .send({
        name: 'Password Only User',
        email: 'pwonly@example.test',
        password: 'pwonly-passphrase-1234',
      })
      .expect(201);
    expect(reg.body.user.role).toBe('CUSTOMER');

    const loginRes = await api
      .post('/api/auth/login')
      .send({
        email: 'pwonly@example.test',
        password: 'pwonly-passphrase-1234',
      })
      .expect(200);
    expect(typeof loginRes.body.token).toBe('string');
  });

  test('first-time Google user creates passwordless customer, issues Evenity JWT, preserves returning session, and prevents replay', async () => {
    const mock = createMockGoogleVerifier();
    const api = request(
      createApp({
        database,
        jwt: testJwt,
        clock,
        googleClientId: TEST_GOOGLE_CLIENT_ID,
        verifyGoogleIdToken: mock.verifier,
      }),
    );

    const ch1 = await issueChallenge(api);
    const challengeRow = await database.oAuthChallenge.findUniqueOrThrow({
      where: { id: ch1.challengeId },
    });
    expect(challengeRow.nonceHash).not.toBe(ch1.nonce);

    mock.tokens.set('google-id-token-1', {
      sub: 'google-sub-primary',
      email: 'meera.kapoor@example.test',
      name: 'Meera Kapoor',
      avatarUrl: 'https://lh3.googleusercontent.com/a/meera',
      nonce: ch1.nonce,
    });

    const firstSignIn = await api
      .post('/api/auth/google')
      .send({ credential: 'google-id-token-1', challengeId: ch1.challengeId })
      .expect(200);

    expect(firstSignIn.headers['cache-control']).toBe('no-store');
    expect(firstSignIn.body.user).toEqual({
      id: expect.any(String),
      name: 'Meera Kapoor',
      email: 'meera.kapoor@example.test',
      role: 'CUSTOMER',
    });
    expect(typeof firstSignIn.body.token).toBe('string');

    const dbUser = await database.user.findUniqueOrThrow({
      where: { id: firstSignIn.body.user.id },
      include: { oauthIdentities: true },
    });
    expect(dbUser.passwordHash).toBeNull();
    expect(dbUser.role).toBe('CUSTOMER');
    expect(dbUser.avatarUrl).toBe('https://lh3.googleusercontent.com/a/meera');
    expect(dbUser.oauthIdentities).toHaveLength(1);
    expect(dbUser.oauthIdentities[0]!.provider).toBe('GOOGLE');
    expect(dbUser.oauthIdentities[0]!.providerSubject).toBe(
      'google-sub-primary',
    );

    // Password login explicitly rejects passwordless Google accounts
    await api
      .post('/api/auth/login')
      .send({
        email: 'meera.kapoor@example.test',
        password: 'any-arbitrary-password-15',
      })
      .expect(401);

    // Evenity JWT works on protected API routes
    const bookingsRes = await api
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${firstSignIn.body.token}`)
      .expect(200);
    expect(bookingsRes.body.bookings).toEqual([]);

    // Replaying the same credential + challenge fails
    await api
      .post('/api/auth/google')
      .send({ credential: 'google-id-token-1', challengeId: ch1.challengeId })
      .expect(401);

    // Nonce mismatch (token1 submitted with fresh challenge2) fails
    const ch2 = await issueChallenge(api);
    await api
      .post('/api/auth/google')
      .send({ credential: 'google-id-token-1', challengeId: ch2.challengeId })
      .expect(401);

    // Returning user authenticates cleanly with fresh token & challenge without duplicating user
    const ch3 = await issueChallenge(api);
    mock.tokens.set('google-id-token-2', {
      sub: 'google-sub-primary',
      email: 'meera.kapoor@example.test',
      name: 'Meera K.',
      avatarUrl: 'https://lh3.googleusercontent.com/a/meera-v2',
      nonce: ch3.nonce,
    });
    const returningSignIn = await api
      .post('/api/auth/google')
      .send({ credential: 'google-id-token-2', challengeId: ch3.challengeId })
      .expect(200);

    expect(returningSignIn.body.user.id).toBe(firstSignIn.body.user.id);
    expect(
      await database.user.count({
        where: { email: 'meera.kapoor@example.test' },
      }),
    ).toBe(1);
  });

  test('concurrent first-time Google registrations for the same subject create one user without failing', async () => {
    const mock = createMockGoogleVerifier();
    const api = request(
      createApp({
        database,
        jwt: testJwt,
        clock,
        googleClientId: TEST_GOOGLE_CLIENT_ID,
        verifyGoogleIdToken: mock.verifier,
      }),
    );

    const [chA, chB] = await Promise.all([
      issueChallenge(api),
      issueChallenge(api),
    ]);
    mock.tokens.set('race-token-a', {
      sub: 'google-sub-race-1',
      email: 'race.user@example.test',
      name: 'Race User',
      avatarUrl: null,
      nonce: chA.nonce,
    });
    mock.tokens.set('race-token-b', {
      sub: 'google-sub-race-1',
      email: 'race.user@example.test',
      name: 'Race User',
      avatarUrl: null,
      nonce: chB.nonce,
    });

    const [resA, resB] = await Promise.all([
      api
        .post('/api/auth/google')
        .send({ credential: 'race-token-a', challengeId: chA.challengeId }),
      api
        .post('/api/auth/google')
        .send({ credential: 'race-token-b', challengeId: chB.challengeId }),
    ]);
    expect(resA.status).toBe(200);
    expect(resB.status).toBe(200);
    expect(resA.body.user.id).toBe(resB.body.user.id);
    expect(
      await database.user.count({ where: { email: 'race.user@example.test' } }),
    ).toBe(1);
  });

  test('blocks silent email takeover, requires ownership proof to link customer, forbids admin linking, and enforces disabled accounts', async () => {
    const mock = createMockGoogleVerifier();
    const api = request(
      createApp({
        database,
        jwt: testJwt,
        clock,
        googleClientId: TEST_GOOGLE_CLIENT_ID,
        verifyGoogleIdToken: mock.verifier,
      }),
    );

    // 1. Existing password customer
    const customerPw = 'existing-customer-passphrase-99';
    await api
      .post('/api/auth/register')
      .send({
        name: 'Existing Customer',
        email: 'existing.cust@example.test',
        password: customerPw,
      })
      .expect(201);
    const beforeCust = await database.user.findUniqueOrThrow({
      where: { email: 'existing.cust@example.test' },
    });

    const chConflict = await issueChallenge(api);
    mock.tokens.set('conflict-token', {
      sub: 'google-sub-existing-cust',
      email: 'existing.cust@example.test',
      name: 'Existing Customer',
      avatarUrl: null,
      nonce: chConflict.nonce,
    });

    // Silent sign-in via Google is blocked cleanly with 409 ACCOUNT_LINKING_REQUIRED
    const conflictRes = await api
      .post('/api/auth/google')
      .send({
        credential: 'conflict-token',
        challengeId: chConflict.challengeId,
      })
      .expect(409);
    expect(conflictRes.body.error.code).toBe('ACCOUNT_LINKING_REQUIRED');
    expect(await database.oAuthIdentity.count()).toBeGreaterThanOrEqual(0);
    expect(
      await database.oAuthIdentity.count({ where: { userId: beforeCust.id } }),
    ).toBe(0);

    // Linking with wrong password fails without linking
    const custLogin = await api
      .post('/api/auth/login')
      .send({ email: 'existing.cust@example.test', password: customerPw })
      .expect(200);
    const chWrongPw = await issueChallenge(api);
    mock.tokens.set('wrong-pw-link-token', {
      sub: 'google-sub-existing-cust',
      email: 'existing.cust@example.test',
      name: 'Existing Customer',
      avatarUrl: null,
      nonce: chWrongPw.nonce,
    });
    await api
      .post('/api/auth/google/link')
      .set('Authorization', `Bearer ${custLogin.body.token}`)
      .send({
        credential: 'wrong-pw-link-token',
        challengeId: chWrongPw.challengeId,
        password: 'wrong-password-attempt',
      })
      .expect(401);
    expect(
      await database.oAuthIdentity.count({ where: { userId: beforeCust.id } }),
    ).toBe(0);

    // Secure linking with valid session + existing password succeeds & keeps passwordHash intact
    const chValidLink = await issueChallenge(api);
    mock.tokens.set('valid-link-token', {
      sub: 'google-sub-existing-cust',
      email: 'existing.cust@example.test',
      name: 'Existing Customer',
      avatarUrl: 'https://lh3.googleusercontent.com/a/linked-cust',
      nonce: chValidLink.nonce,
    });
    const linkRes = await api
      .post('/api/auth/google/link')
      .set('Authorization', `Bearer ${custLogin.body.token}`)
      .send({
        credential: 'valid-link-token',
        challengeId: chValidLink.challengeId,
        password: customerPw,
      })
      .expect(200);
    expect(linkRes.body.linked).toBe(true);

    const afterCust = await database.user.findUniqueOrThrow({
      where: { id: beforeCust.id },
      include: { oauthIdentities: true },
    });
    expect(afterCust.passwordHash).toBe(beforeCust.passwordHash);
    expect(afterCust.oauthIdentities).toHaveLength(1);

    // Password login still works after Google linking
    await api
      .post('/api/auth/login')
      .send({ email: 'existing.cust@example.test', password: customerPw })
      .expect(200);

    // 2. Existing admin cannot be linked via public Google auth OR /link
    const adminPw = 'admin-secret-passphrase-101';
    const adminUser = await provisionAdministrator(
      {
        name: 'Sec Admin',
        email: 'admin.sec@example.test',
        password: adminPw,
      },
      (account) => createUser(database, account),
    );
    const chAdmin1 = await issueChallenge(api);
    mock.tokens.set('admin-google-token', {
      sub: 'google-sub-admin',
      email: 'admin.sec@example.test',
      name: 'Sec Admin',
      avatarUrl: null,
      nonce: chAdmin1.nonce,
    });
    const adminBlocked1 = await api
      .post('/api/auth/google')
      .send({
        credential: 'admin-google-token',
        challengeId: chAdmin1.challengeId,
        linkPassword: adminPw,
      })
      .expect(403);
    expect(adminBlocked1.body.error.code).toBe('ADMIN_GOOGLE_LINK_FORBIDDEN');

    const adminToken = await createJwtService(testJwt, clock).issue(adminUser);
    const chAdmin2 = await issueChallenge(api);
    mock.tokens.set('admin-link-token', {
      sub: 'google-sub-admin',
      email: 'admin.sec@example.test',
      name: 'Sec Admin',
      avatarUrl: null,
      nonce: chAdmin2.nonce,
    });
    await api
      .post('/api/auth/google/link')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        credential: 'admin-link-token',
        challengeId: chAdmin2.challengeId,
        password: adminPw,
      })
      .expect(403);
    expect(
      await database.oAuthIdentity.count({ where: { userId: adminUser.id } }),
    ).toBe(0);

    // 3. Disabled account cannot authenticate via Google or existing JWT
    await database.user.update({
      where: { id: beforeCust.id },
      data: { disabledAt: now },
    });
    const chDisabled = await issueChallenge(api);
    mock.tokens.set('disabled-cust-token', {
      sub: 'google-sub-existing-cust',
      email: 'existing.cust@example.test',
      name: 'Existing Customer',
      avatarUrl: null,
      nonce: chDisabled.nonce,
    });
    const disabledRes = await api
      .post('/api/auth/google')
      .send({
        credential: 'disabled-cust-token',
        challengeId: chDisabled.challengeId,
      })
      .expect(403);
    expect(disabledRes.body.error.code).toBe('ACCOUNT_DISABLED');

    await api
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${custLogin.body.token}`)
      .expect(401);
  });

  test('enforces cross-origin CSRF protection, expiration on challenges, and rate limits', async () => {
    const mock = createMockGoogleVerifier();
    const api = request(
      createApp({
        database,
        jwt: testJwt,
        clock,
        corsOrigin: 'https://eveniity.vercel.app',
        googleClientId: TEST_GOOGLE_CLIENT_ID,
        verifyGoogleIdToken: mock.verifier,
      }),
    );

    // Untrusted Origin & cross-site header rejected
    await api
      .post('/api/auth/google/challenge')
      .set('Origin', 'https://attacker.example')
      .send({})
      .expect(403);

    await api
      .post('/api/auth/google')
      .set('Sec-Fetch-Site', 'cross-site')
      .set('Origin', 'https://eveniity.vercel.app')
      .send({
        credential: 'x'.repeat(20),
        challengeId: '00000000-0000-4000-8000-000000000000',
      })
      .expect(403);

    // Expired challenge rejected after clock advances past 10 minutes
    const chExp = await api
      .post('/api/auth/google/challenge')
      .set('Origin', 'https://eveniity.vercel.app')
      .send({})
      .expect(201);
    now = new Date(now.getTime() + 11 * 60_000);
    mock.tokens.set('exp-ch-token', {
      sub: 'google-sub-exp-ch',
      email: 'exp.ch@example.test',
      name: 'Expired Challenge User',
      avatarUrl: null,
      nonce: chExp.body.nonce,
    });
    await api
      .post('/api/auth/google')
      .set('Origin', 'https://eveniity.vercel.app')
      .send({
        credential: 'exp-ch-token',
        challengeId: chExp.body.challengeId,
      })
      .expect(401);

    // Rate limit (10 attempts per minute) triggers 429
    for (let i = 0; i < 9; i += 1) {
      await api
        .post('/api/auth/google')
        .set('Origin', 'https://eveniity.vercel.app')
        .send({});
    }
    const rateLimited = await api
      .post('/api/auth/google')
      .set('Origin', 'https://eveniity.vercel.app')
      .send({})
      .expect(429);
    expect(rateLimited.headers['retry-after']).toBeDefined();
  });

  test('interactive expectedNonce flow enforces single-use challenge, nonce match, and replay marker uniqueness', async () => {
    const mock = createMockGoogleVerifier();
    const api = request(
      createApp({
        database,
        jwt: testJwt,
        clock,
        googleClientId: TEST_GOOGLE_CLIENT_ID,
        verifyGoogleIdToken: mock.verifier,
      }),
    );

    const ch1 = await issueChallenge(api);
    const clientNonce = 'client-csprng-nonce-1234567890abcdef';
    mock.tokens.set('client-nonce-token', {
      sub: 'google-sub-client-nonce',
      email: 'client.nonce@example.test',
      name: 'Client Nonce User',
      avatarUrl: null,
      nonce: clientNonce,
    });

    // Mismatched expectedNonce fails
    await api
      .post('/api/auth/google')
      .send({
        credential: 'client-nonce-token',
        challengeId: ch1.challengeId,
        expectedNonce: 'wrong-client-nonce-000000',
      })
      .expect(401);

    // Valid first sign-in succeeds
    const success = await api
      .post('/api/auth/google')
      .send({
        credential: 'client-nonce-token',
        challengeId: ch1.challengeId,
        expectedNonce: clientNonce,
      })
      .expect(200);
    expect(success.body.user.email).toBe('client.nonce@example.test');

    // Replay with a freshly minted challengeId is still blocked by the deterministic replay marker
    const ch2 = await issueChallenge(api);
    await api
      .post('/api/auth/google')
      .send({
        credential: 'client-nonce-token',
        challengeId: ch2.challengeId,
        expectedNonce: clientNonce,
      })
      .expect(401);
  });
});
