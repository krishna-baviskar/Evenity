import { createHash, randomBytes } from 'node:crypto';

import type {
  GoogleChallengeResponse,
  GoogleLinkResponse,
  LoginResponse,
  PublicUser,
} from '@evenity/contracts';
import { OAuth2Client, type TokenPayload } from 'google-auth-library';
import { z } from 'zod';

import { Prisma, type PrismaClient } from '../generated/prisma/client.ts';
import {
  AccountDisabled,
  AccountLinkingRequired,
  AdminGoogleLinkingForbidden,
  InvalidCredentials,
  InvalidGoogleCredential,
  InvalidGoogleOrigin,
} from './errors.ts';
import { verifyPassword } from './passwords.ts';
import type { Clock } from './tokens.ts';

const GOOGLE_ISSUERS = new Set([
  'accounts.google.com',
  'https://accounts.google.com',
]);
const CHALLENGE_TTL_MS = 10 * 60 * 1000;
const CHALLENGE_RETENTION_MS = 24 * 60 * 60 * 1000;
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

export interface GoogleAuthConfig {
  clientId: string;
}

export interface GoogleIdTokenClaims {
  sub: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  nonce: string;
}

export type GoogleIdTokenVerifier = (
  credential: string,
) => Promise<GoogleIdTokenClaims>;

export const googleLoginSchema = z.strictObject({
  credential: z.string().trim().min(10).max(8192),
  challengeId: z.uuid(),
  expectedNonce: z.string().trim().min(16).max(255).optional(),
  linkPassword: z.string().min(1).max(128).optional(),
});

export const googleLinkSchema = z.strictObject({
  credential: z.string().trim().min(10).max(8192),
  challengeId: z.uuid(),
  expectedNonce: z.string().trim().min(16).max(255).optional(),
  password: z.string().min(1).max(128),
});

export function readGoogleAuthConfig(
  env: Readonly<Record<string, string | undefined>>,
): GoogleAuthConfig | null {
  const clientId = env.GOOGLE_CLIENT_ID?.trim();
  if (!clientId) return null;
  return { clientId };
}

function hashChallengeNonce(nonce: string): string {
  return createHash('sha256').update(nonce).digest('hex');
}

function sanitizeAvatarUrl(picture: unknown): string | null {
  if (typeof picture !== 'string') return null;
  const trimmed = picture.trim();
  if (!trimmed || trimmed.length > 500) return null;
  const parsed = URL.parse(trimmed);
  if (!parsed || parsed.protocol !== 'https:') return null;
  return parsed.toString();
}

function normalizeDisplayName(name: unknown, email: string): string {
  const raw = typeof name === 'string' ? name.replace(/\s+/g, ' ').trim() : '';
  if (raw.length > 0) return raw.slice(0, 120);
  const localPart = email.split('@')[0] ?? 'Evenity Guest';
  return localPart.slice(0, 120);
}

function extractHostOnly(rawHostHeader: string | undefined): string | null {
  if (!rawHostHeader) return null;
  const firstHost = rawHostHeader.split(',')[0]?.trim();
  if (!firstHost) return null;
  const parsed = URL.parse(`http://${firstHost}`);
  return parsed ? parsed.hostname.toLowerCase() : null;
}

export function assertTrustedAuthOrigin(
  headers: {
    origin?: string | undefined;
    host?: string | undefined;
    forwardedHost?: string | undefined;
    secFetchSite?: string | undefined;
  },
  configuredCorsOrigin?: string | undefined,
): void {
  const secFetchSite = headers.secFetchSite?.trim().toLowerCase();
  if (secFetchSite === 'cross-site') {
    throw new InvalidGoogleOrigin(
      'Cross-site Google authentication requests are rejected.',
    );
  }

  const origin = headers.origin?.trim();
  if (!origin) return;

  const parsedOrigin = URL.parse(origin);
  if (
    !parsedOrigin ||
    !['http:', 'https:'].includes(parsedOrigin.protocol) ||
    parsedOrigin.origin !== origin
  ) {
    throw new InvalidGoogleOrigin('Malformed request origin.');
  }

  if (configuredCorsOrigin) {
    if (origin !== configuredCorsOrigin) {
      throw new InvalidGoogleOrigin(
        'Origin does not match configured CORS_ALLOWED_ORIGIN.',
      );
    }
    return;
  }

  const requestHost =
    extractHostOnly(headers.forwardedHost) ?? extractHostOnly(headers.host);
  if (!requestHost) return;

  const originHost = parsedOrigin.hostname.toLowerCase();
  if (originHost === requestHost) return;
  if (LOOPBACK_HOSTS.has(originHost) && LOOPBACK_HOSTS.has(requestHost)) {
    return;
  }

  throw new InvalidGoogleOrigin('Origin host mismatch.');
}

export function validateVerifiedGoogleClaims(
  payload:
    { [K in keyof TokenPayload]?: TokenPayload[K] | undefined } | undefined,
  expectedClientId: string,
  now: Date = new Date(),
): GoogleIdTokenClaims {
  if (!payload) {
    throw new InvalidGoogleCredential('Google token payload is missing.');
  }

  if (!payload.iss || !GOOGLE_ISSUERS.has(payload.iss)) {
    throw new InvalidGoogleCredential('Invalid Google token issuer.');
  }

  const audiences = Array.isArray(payload.aud)
    ? payload.aud
    : typeof payload.aud === 'string'
      ? [payload.aud]
      : [];
  if (audiences.length !== 1 || audiences[0] !== expectedClientId) {
    throw new InvalidGoogleCredential('Google token audience mismatch.');
  }

  const nowSeconds = Math.floor(now.getTime() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= nowSeconds) {
    throw new InvalidGoogleCredential('Google ID token has expired.');
  }

  const sub = typeof payload.sub === 'string' ? payload.sub.trim() : '';
  if (!sub || sub.length > 255) {
    throw new InvalidGoogleCredential('Missing Google subject identifier.');
  }

  if (payload.email_verified !== true || typeof payload.email !== 'string') {
    throw new InvalidGoogleCredential('Verified Google email is required.');
  }

  const normalizedEmail = z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email().max(254))
    .safeParse(payload.email);
  if (!normalizedEmail.success) {
    throw new InvalidGoogleCredential('Invalid Google email address.');
  }

  const nonce = typeof payload.nonce === 'string' ? payload.nonce.trim() : '';
  if (nonce.length < 16 || nonce.length > 255) {
    throw new InvalidGoogleCredential('Missing Google authentication nonce.');
  }

  return {
    sub,
    email: normalizedEmail.data,
    name: normalizeDisplayName(payload.name, normalizedEmail.data),
    avatarUrl: sanitizeAvatarUrl(payload.picture),
    nonce,
  };
}

export function createGoogleIdTokenVerifier(
  clientId: string,
  clock: Clock = () => new Date(),
): GoogleIdTokenVerifier {
  const client = new OAuth2Client(clientId);

  return async (credential: string): Promise<GoogleIdTokenClaims> => {
    let payload: TokenPayload | undefined;
    try {
      const ticket = await client.verifyIdToken({
        idToken: credential,
        audience: clientId,
      });
      payload = ticket.getPayload();
    } catch {
      throw new InvalidGoogleCredential('Google ID token verification failed.');
    }

    return validateVerifiedGoogleClaims(payload, clientId, clock());
  };
}

export async function issueGoogleChallenge(
  database: PrismaClient,
  clock: Clock = () => new Date(),
): Promise<GoogleChallengeResponse> {
  const now = clock();
  const expiresAt = new Date(now.getTime() + CHALLENGE_TTL_MS);
  const cleanupBefore = new Date(now.getTime() - CHALLENGE_RETENTION_MS);
  const nonce = randomBytes(32).toString('base64url');
  const nonceHash = hashChallengeNonce(nonce);

  await database.oAuthChallenge.deleteMany({
    where: { expiresAt: { lt: cleanupBefore } },
  });

  const challenge = await database.oAuthChallenge.create({
    data: {
      provider: 'GOOGLE',
      nonceHash,
      expiresAt,
      createdAt: now,
    },
    select: { id: true, expiresAt: true },
  });

  return {
    challengeId: challenge.id,
    nonce,
    expiresAt: challenge.expiresAt.toISOString(),
  };
}

function deterministicReplayMarkerId(nonce: string): string {
  const bytes = createHash('sha256')
    .update(`evenity:google:replay:${nonce}`)
    .digest();
  bytes[6] = (bytes[6]! & 0x0f) | 0x50;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bytes.subarray(0, 16).toString('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32),
  ].join('-');
}

async function consumeGoogleChallenge(
  database: PrismaClient,
  challengeId: string,
  nonce: string,
  now: Date,
  expectedNonce?: string | undefined,
): Promise<void> {
  if (expectedNonce !== undefined) {
    if (nonce !== expectedNonce) {
      throw new InvalidGoogleCredential(
        'Google authentication nonce mismatch.',
      );
    }

    const nonceHash = hashChallengeNonce(nonce);
    const markerId = deterministicReplayMarkerId(nonce);
    try {
      await database.$transaction(async (tx) => {
        const consumed = await tx.$queryRaw<Array<{ id: string }>>`
          UPDATE "oauth_challenges"
          SET "consumed_at" = ${now}
          WHERE "id" = ${challengeId}::uuid
            AND "provider" = 'GOOGLE'
            AND "consumed_at" IS NULL
            AND "expires_at" > ${now}
          RETURNING "id"
        `;
        if (consumed.length !== 1) {
          throw new InvalidGoogleCredential(
            'Google authentication challenge is invalid, expired, or already used.',
          );
        }

        await tx.oAuthChallenge.create({
          data: {
            id: markerId,
            provider: 'GOOGLE_REPLAY',
            nonceHash,
            expiresAt: new Date(now.getTime() + CHALLENGE_RETENTION_MS),
            consumedAt: now,
            createdAt: now,
          },
        });
      });
      return;
    } catch (error) {
      if (error instanceof InvalidGoogleCredential) throw error;
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new InvalidGoogleCredential(
          'Google credential has already been used.',
        );
      }
      throw error;
    }
  }

  const nonceHash = hashChallengeNonce(nonce);
  const consumed = await database.$queryRaw<Array<{ id: string }>>`
    UPDATE "oauth_challenges"
    SET "consumed_at" = ${now}
    WHERE "id" = ${challengeId}::uuid
      AND "provider" = 'GOOGLE'
      AND "nonce_hash" = ${nonceHash}
      AND "consumed_at" IS NULL
      AND "expires_at" > ${now}
    RETURNING "id"
  `;

  if (consumed.length !== 1) {
    throw new InvalidGoogleCredential(
      'Google authentication challenge is invalid, expired, or already used.',
    );
  }
}

export async function authenticateWithGoogle(options: {
  database: PrismaClient;
  verifyIdToken: GoogleIdTokenVerifier;
  issueToken: (user: PublicUser) => Promise<string>;
  input: z.infer<typeof googleLoginSchema>;
  clock?: Clock;
}): Promise<LoginResponse> {
  const now = (options.clock ?? (() => new Date()))();
  const claims = await options.verifyIdToken(options.input.credential);
  await consumeGoogleChallenge(
    options.database,
    options.input.challengeId,
    claims.nonce,
    now,
    options.input.expectedNonce,
  );

  const existingIdentity = await options.database.oAuthIdentity.findUnique({
    where: {
      provider_providerSubject: {
        provider: 'GOOGLE',
        providerSubject: claims.sub,
      },
    },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          avatarUrl: true,
          disabledAt: true,
        },
      },
    },
  });

  if (existingIdentity) {
    if (existingIdentity.user.disabledAt !== null) {
      throw new AccountDisabled();
    }

    if (
      claims.avatarUrl &&
      existingIdentity.user.avatarUrl !== claims.avatarUrl
    ) {
      await options.database.user.update({
        where: { id: existingIdentity.user.id },
        data: { avatarUrl: claims.avatarUrl },
      });
    }

    const user: PublicUser = {
      id: existingIdentity.user.id,
      name: existingIdentity.user.name,
      email: existingIdentity.user.email,
      role: existingIdentity.user.role,
    };
    return { token: await options.issueToken(user), user };
  }

  const existingByEmail = await options.database.user.findUnique({
    where: { email: claims.email },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      passwordHash: true,
      avatarUrl: true,
      disabledAt: true,
    },
  });

  if (existingByEmail) {
    if (existingByEmail.disabledAt !== null) {
      throw new AccountDisabled();
    }
    if (existingByEmail.role === 'ADMIN') {
      throw new AdminGoogleLinkingForbidden();
    }
    if (!options.input.linkPassword || !existingByEmail.passwordHash) {
      throw new AccountLinkingRequired();
    }

    const passwordMatches = await verifyPassword(
      existingByEmail.passwordHash,
      options.input.linkPassword,
    );
    if (!passwordMatches) {
      throw new InvalidCredentials();
    }

    await options.database.$transaction(async (tx) => {
      await tx.oAuthIdentity.create({
        data: {
          userId: existingByEmail.id,
          provider: 'GOOGLE',
          providerSubject: claims.sub,
        },
      });
      if (claims.avatarUrl && !existingByEmail.avatarUrl) {
        await tx.user.update({
          where: { id: existingByEmail.id },
          data: { avatarUrl: claims.avatarUrl },
        });
      }
    });

    const user: PublicUser = {
      id: existingByEmail.id,
      name: existingByEmail.name,
      email: existingByEmail.email,
      role: existingByEmail.role,
    };
    return { token: await options.issueToken(user), user };
  }

  try {
    const createdUser = await options.database.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: claims.name,
          email: claims.email,
          passwordHash: null,
          avatarUrl: claims.avatarUrl,
          role: 'CUSTOMER',
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
        },
      });

      await tx.oAuthIdentity.create({
        data: {
          userId: user.id,
          provider: 'GOOGLE',
          providerSubject: claims.sub,
        },
      });

      return user;
    });

    return { token: await options.issueToken(createdUser), user: createdUser };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      // Recover deterministically if a concurrent first-time sign-in with the exact same Google sub committed first.
      const racedIdentity = await options.database.oAuthIdentity.findUnique({
        where: {
          provider_providerSubject: {
            provider: 'GOOGLE',
            providerSubject: claims.sub,
          },
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              role: true,
              disabledAt: true,
            },
          },
        },
      });

      if (racedIdentity) {
        if (racedIdentity.user.disabledAt !== null) {
          throw new AccountDisabled();
        }
        const user: PublicUser = {
          id: racedIdentity.user.id,
          name: racedIdentity.user.name,
          email: racedIdentity.user.email,
          role: racedIdentity.user.role,
        };
        return { token: await options.issueToken(user), user };
      }

      throw new AccountLinkingRequired();
    }
    throw error;
  }
}

export async function linkGoogleAccount(options: {
  database: PrismaClient;
  userId: string;
  role: PublicUser['role'];
  verifyIdToken: GoogleIdTokenVerifier;
  input: z.infer<typeof googleLinkSchema>;
  clock?: Clock;
}): Promise<GoogleLinkResponse> {
  if (options.role === 'ADMIN') {
    throw new AdminGoogleLinkingForbidden();
  }

  const now = (options.clock ?? (() => new Date()))();
  const claims = await options.verifyIdToken(options.input.credential);
  await consumeGoogleChallenge(
    options.database,
    options.input.challengeId,
    claims.nonce,
    now,
    options.input.expectedNonce,
  );

  const user = await options.database.user.findUnique({
    where: { id: options.userId },
    select: {
      id: true,
      email: true,
      role: true,
      passwordHash: true,
      avatarUrl: true,
      disabledAt: true,
    },
  });

  if (!user || user.disabledAt !== null) {
    throw new AccountDisabled();
  }
  if (user.role === 'ADMIN') {
    throw new AdminGoogleLinkingForbidden();
  }
  if (user.email !== claims.email) {
    throw new AccountLinkingRequired();
  }
  if (!user.passwordHash) {
    throw new InvalidCredentials();
  }

  const passwordValid = await verifyPassword(
    user.passwordHash,
    options.input.password,
  );
  if (!passwordValid) {
    throw new InvalidCredentials();
  }

  try {
    await options.database.$transaction(async (tx) => {
      await tx.oAuthIdentity.create({
        data: {
          userId: user.id,
          provider: 'GOOGLE',
          providerSubject: claims.sub,
        },
      });
      if (claims.avatarUrl && !user.avatarUrl) {
        await tx.user.update({
          where: { id: user.id },
          data: { avatarUrl: claims.avatarUrl },
        });
      }
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new AccountLinkingRequired();
    }
    throw error;
  }

  return { linked: true, provider: 'GOOGLE' };
}
