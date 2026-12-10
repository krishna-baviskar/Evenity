import { jwtVerify } from 'jose';
import { expect, test } from 'vitest';

import { createJwtService, readJwtConfig } from '../src/auth/tokens.ts';
import { testClock, testJwt } from './test-auth.ts';

const identity = {
  id: 'd9431952-17a9-40ac-8958-e9222f962fe4',
  role: 'CUSTOMER',
} as const;

test('verifies a valid access token and rejects it exactly at expiration', async () => {
  let now = testClock();
  const tokens = createJwtService(testJwt, () => now);
  const token = await tokens.issue(identity);
  const verify = Object.getOwnPropertyDescriptor(tokens, 'verify')?.value as
    ((value: string) => Promise<typeof identity | null>) | undefined;

  expect(await verify?.(token)).toEqual(identity);
  now = new Date(now.getTime() + testJwt.lifetimeSeconds * 1000);
  expect(await verify?.(token)).toBeNull();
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
