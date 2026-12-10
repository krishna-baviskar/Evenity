import { createApp } from '../src/app.ts';
import type { JwtConfig } from '../src/auth/tokens.ts';
import type { PrismaClient } from '../src/generated/prisma/client.ts';

export const testJwt = {
  key: new Uint8Array(32).fill(7),
  issuer: 'evenity-test',
  audience: 'evenity-test-api',
  lifetimeSeconds: 900,
} satisfies JwtConfig;

export const testClock = () => new Date('2026-12-11T00:00:00Z');

export function createAuthTestApp(database: PrismaClient) {
  return createApp({ database, jwt: testJwt, clock: testClock });
}
