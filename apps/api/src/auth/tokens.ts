import type { PublicUser } from '@evenity/contracts';
import { errors, jwtVerify, SignJWT } from 'jose';
import { z } from 'zod';

import { identitySchema, type AuthenticatedIdentity } from './access.ts';

const algorithm = 'HS256';
const jwtConfigSchema = z.object({
  key: z.instanceof(Uint8Array).refine((key) => key.byteLength >= 32),
  issuer: z.string().trim().min(1).max(128),
  audience: z.string().trim().min(1).max(128),
  lifetimeSeconds: z.int().min(60).max(3600),
});

export type Clock = () => Date;
export type JwtConfig = z.infer<typeof jwtConfigSchema>;

function validateConfig(config: JwtConfig): JwtConfig {
  const result = jwtConfigSchema.safeParse(config);
  if (!result.success) {
    throw new Error(
      'JWT requires a key of at least 32 bytes, issuer, audience, and a lifetime of 60 to 3600 seconds.',
    );
  }
  return result.data;
}

export function readJwtConfig(env: NodeJS.ProcessEnv): JwtConfig {
  const encoded = env.JWT_SECRET;
  const key = Buffer.from(encoded ?? '', 'base64url');
  if (!encoded || encoded !== key.toString('base64url')) {
    throw new Error(
      'JWT_SECRET must be unpadded base64url encoding of at least 32 random bytes.',
    );
  }
  return validateConfig({
    key,
    issuer: env.JWT_ISSUER ?? 'evenity',
    audience: env.JWT_AUDIENCE ?? 'evenity-api',
    lifetimeSeconds: Number(env.JWT_LIFETIME_SECONDS ?? '900'),
  });
}

export function createJwtService(
  config: JwtConfig,
  clock: Clock = () => new Date(),
) {
  const { key, issuer, audience, lifetimeSeconds } = validateConfig(config);
  const signingKey = Uint8Array.from(key);

  return {
    issue({ id, role }: Pick<PublicUser, 'id' | 'role'>): Promise<string> {
      const issuedAt = Math.floor(clock().getTime() / 1000);
      return new SignJWT({ role })
        .setProtectedHeader({ alg: algorithm, typ: 'JWT' })
        .setSubject(id)
        .setIssuedAt(issuedAt)
        .setExpirationTime(issuedAt + lifetimeSeconds)
        .setIssuer(issuer)
        .setAudience(audience)
        .sign(signingKey);
    },
    async verify(token: string): Promise<AuthenticatedIdentity | null> {
      try {
        const { payload } = await jwtVerify(token, signingKey, {
          algorithms: [algorithm],
          typ: 'JWT',
          issuer,
          audience,
          requiredClaims: ['sub', 'role', 'iat', 'exp'],
          maxTokenAge: lifetimeSeconds,
          currentDate: clock(),
        });
        const identity = identitySchema.safeParse({
          id: payload.sub,
          role: payload.role,
        });
        return identity.success ? identity.data : null;
      } catch (error) {
        if (error instanceof errors.JOSEError) return null;
        throw error;
      }
    },
  };
}
