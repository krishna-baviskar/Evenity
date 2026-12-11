import type { Request, RequestHandler } from 'express';
import { z } from 'zod';

import { AuthenticationRequired, InsufficientPermissions } from './errors.ts';

export const identitySchema = z.object({
  id: z.uuid(),
  role: z.enum(['CUSTOMER', 'ADMIN']),
});

export type AuthenticatedIdentity = z.infer<typeof identitySchema>;

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthenticatedIdentity;
  }
}

type FindIdentity = (id: string) => Promise<AuthenticatedIdentity | null>;
type VerifyToken = (token: string) => Promise<AuthenticatedIdentity | null>;

export function createAuthentication(
  verify: VerifyToken,
  findIdentity: FindIdentity,
): RequestHandler {
  return async (request, _response, next) => {
    const token = /^Bearer +([^\s,]+)$/i.exec(
      request.get('Authorization') ?? '',
    )?.[1];
    const claims = token ? await verify(token) : null;
    if (!claims) throw new AuthenticationRequired();

    const identity = await findIdentity(claims.id);
    if (
      !identity ||
      identity.id !== claims.id ||
      identity.role !== claims.role
    ) {
      throw new AuthenticationRequired();
    }
    request.auth = identity;
    next();
  };
}

export function requireRoles(
  ...roles: AuthenticatedIdentity['role'][]
): RequestHandler {
  return (request, _response, next) => {
    const { role } = requireIdentity(request);
    if (!roles.includes(role)) throw new InsufficientPermissions();
    next();
  };
}

export function requireIdentity(request: Request): AuthenticatedIdentity {
  if (!request.auth) throw new AuthenticationRequired();
  return request.auth;
}
