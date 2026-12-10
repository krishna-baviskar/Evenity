import { jwtVerify, SignJWT } from 'jose';
import { expect, test } from 'vitest';

import { createJwtService, readJwtConfig } from '../src/auth/tokens.ts';
import { testClock, testJwt } from './test-auth.ts';

const identity = {
  id: 'd9431952-17a9-40ac-8958-e9222f962fe4',
  role: 'CUSTOMER',
} as const;

const signedClaims = {
  sub: identity.id,
  role: identity.role,
  iss: testJwt.issuer,
  aud: testJwt.audience,
  iat: testClock().getTime() / 1000,
  exp: testClock().getTime() / 1000 + testJwt.lifetimeSeconds,
};

test.each([
  ['missing subject', { sub: undefined }],
  ['missing role', { role: undefined }],
  ['missing issued-at', { iat: undefined }],
  ['missing expiration', { exp: undefined }],
  ['missing issuer', { iss: undefined }],
  ['missing audience', { aud: undefined }],
  ['wrong issuer', { iss: 'different-issuer' }],
  ['wrong audience', { aud: 'different-api' }],
  ['unknown role', { role: 'SUPERUSER' }],
  ['non-UUID subject', { sub: 'other' }],
  ['future issue time', { iat: signedClaims.iat + 60 }],
  ['invalid expiration type', { exp: 'not-a-timestamp' }],
])('rejects a signed token with %s', async (_label, change) => {
  const claims: Record<string, unknown> = { ...signedClaims, ...change };
  const token = await new SignJWT(claims)
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .sign(testJwt.key);
  expect(await createJwtService(testJwt, testClock).verify(token)).toBeNull();
});

test('rejects malformed tokens, wrong keys, unsupported algorithms and payload tampering', async () => {
  const tokens = createJwtService(testJwt, testClock);
  const wrongKey = await createJwtService(
    { ...testJwt, key: new Uint8Array(32).fill(5) },
    testClock,
  ).issue(identity);
  const wrongAlgorithm = await new SignJWT(signedClaims)
    .setProtectedHeader({ alg: 'HS512', typ: 'JWT' })
    .sign(testJwt.key);
  const [header, , signature] = (await tokens.issue(identity)).split('.');
  const changed = Buffer.from(
    JSON.stringify({ ...signedClaims, role: 'ADMIN' }),
  ).toString('base64url');

  for (const token of [
    'malformed',
    wrongKey,
    wrongAlgorithm,
    [header, changed, signature].join('.'),
  ]) {
    expect(await tokens.verify(token)).toBeNull();
  }
});

test('verifies a valid access token and rejects it exactly at expiration', async () => {
  let now = testClock();
  const tokens = createJwtService(testJwt, () => now);
  const token = await tokens.issue(identity);
  expect(await tokens.verify(token)).toEqual(identity);
  now = new Date(now.getTime() + testJwt.lifetimeSeconds * 1000);
  expect(await tokens.verify(token)).toBeNull();
});

test('issues HS256 tokens with the configured issuer, audience and lifetime', async () => {
  const lifetimeSeconds = 321;
  const tokens = createJwtService({ ...testJwt, lifetimeSeconds }, testClock);
  const token = await tokens.issue(identity);
  const { payload, protectedHeader } = await jwtVerify(token, testJwt.key, {
    algorithms: ['HS256'],
    currentDate: testClock(),
  });
  const issuedAt = testClock().getTime() / 1000;
  expect(protectedHeader).toEqual({ alg: 'HS256', typ: 'JWT' });
  expect(payload).toEqual({
    sub: identity.id,
    role: identity.role,
    iss: testJwt.issuer,
    aud: testJwt.audience,
    iat: issuedAt,
    exp: issuedAt + lifetimeSeconds,
  });
});

test('reads environment defaults and rejects missing, malformed or weak signing keys', () => {
  const encoded = Buffer.from(testJwt.key).toString('base64url');
  const settings = readJwtConfig({ JWT_SECRET: encoded });
  expect(settings.lifetimeSeconds).toBe(900);
  expect(settings.issuer).toBe('evenity');
  expect(settings.audience).toBe('evenity-api');
  for (const env of [
    {},
    { JWT_SECRET: 'not base64!' },
    { JWT_SECRET: 'eA' },
    { JWT_SECRET: encoded, JWT_LIFETIME_SECONDS: '1' },
  ]) {
    expect(() => readJwtConfig(env)).toThrow(/JWT/);
  }
});
