import type { RegistrationResponse } from '@evenity/contracts';
import { json, Router, type Request } from 'express';

import type { PrismaClient } from '../generated/prisma/client.ts';
import { InvalidRequest } from '../http/errors.ts';
import { createAuthentication, requireIdentity } from './access.ts';
import { GoogleAuthNotConfigured } from './errors.ts';
import {
  assertTrustedAuthOrigin,
  authenticateWithGoogle,
  createGoogleIdTokenVerifier,
  googleLinkSchema,
  googleLoginSchema,
  issueGoogleChallenge,
  linkGoogleAccount,
  type GoogleIdTokenVerifier,
} from './google.ts';
import { login } from './login.ts';
import { loginSchema } from './login-schema.ts';
import { limitAuthRequests } from './rate-limit.ts';
import { registerCustomer } from './register-customer.ts';
import { registrationSchema } from './registration-schema.ts';
import type { Clock, createJwtService } from './tokens.ts';
import { findUserCredentials, findUserIdentity } from './user-repository.ts';

export interface GoogleAuthRouterOptions {
  corsOrigin?: string | undefined;
  googleClientId?: string | undefined;
  verifyGoogleIdToken?: GoogleIdTokenVerifier | undefined;
}

function checkTrustedOrigin(
  request: Request,
  corsOrigin?: string | undefined,
): void {
  assertTrustedAuthOrigin(
    {
      origin: request.get('Origin'),
      host: request.get('Host'),
      forwardedHost: request.get('X-Forwarded-Host'),
      secFetchSite: request.get('Sec-Fetch-Site'),
    },
    corsOrigin,
  );
}

export function createAuthRouter(
  database: PrismaClient,
  tokens: ReturnType<typeof createJwtService>,
  clock: Clock = () => new Date(),
  googleOptions?: GoogleAuthRouterOptions,
) {
  const router = Router();
  const parseJson = json({ limit: '8kb' });
  const parseGoogleJson = json({ limit: '16kb' });
  const googleClientId = googleOptions?.googleClientId?.trim() || undefined;
  const verifyGoogleIdToken =
    googleOptions?.verifyGoogleIdToken ??
    (googleClientId
      ? createGoogleIdTokenVerifier(googleClientId, clock)
      : undefined);
  const authenticate = createAuthentication(tokens.verify, (id) =>
    findUserIdentity(database, id),
  );

  router.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });
  router.post(
    '/register',
    limitAuthRequests(5, clock),
    parseJson,
    async (request, response) => {
      const registration = registrationSchema.safeParse(request.body);
      if (!registration.success) {
        throw new InvalidRequest('Provide a valid name, email and password.');
      }

      const body: RegistrationResponse = {
        user: await registerCustomer(database, registration.data),
      };
      response.status(201).json(body);
    },
  );
  router.post(
    '/login',
    limitAuthRequests(10, clock),
    parseJson,
    async (request, response) => {
      const credentials = loginSchema.safeParse(request.body);
      if (!credentials.success) {
        throw new InvalidRequest('Provide a valid email and password.');
      }
      const body = await login(
        credentials.data,
        (email) => findUserCredentials(database, email),
        tokens.issue,
      );
      response.status(200).json(body);
    },
  );
  router.post(
    '/google/challenge',
    limitAuthRequests(20, clock),
    (request, response, next) => {
      checkTrustedOrigin(request, googleOptions?.corsOrigin);
      next();
    },
    async (_request, response) => {
      if (!verifyGoogleIdToken) {
        throw new GoogleAuthNotConfigured();
      }
      response.status(201).json(await issueGoogleChallenge(database, clock));
    },
  );
  router.post(
    '/google',
    limitAuthRequests(10, clock),
    (request, _response, next) => {
      checkTrustedOrigin(request, googleOptions?.corsOrigin);
      next();
    },
    parseGoogleJson,
    async (request, response) => {
      if (!verifyGoogleIdToken) {
        throw new GoogleAuthNotConfigured();
      }
      const payload = googleLoginSchema.safeParse(request.body);
      if (!payload.success) {
        throw new InvalidRequest('Provide a valid Google sign-in credential.');
      }
      const body = await authenticateWithGoogle({
        database,
        verifyIdToken: verifyGoogleIdToken,
        issueToken: tokens.issue,
        input: payload.data,
        clock,
      });
      response.status(200).json(body);
    },
  );
  router.post(
    '/google/link',
    limitAuthRequests(10, clock),
    (request, _response, next) => {
      checkTrustedOrigin(request, googleOptions?.corsOrigin);
      next();
    },
    authenticate,
    parseGoogleJson,
    async (request, response) => {
      if (!verifyGoogleIdToken) {
        throw new GoogleAuthNotConfigured();
      }
      const identity = requireIdentity(request);
      const payload = googleLinkSchema.safeParse(request.body);
      if (!payload.success) {
        throw new InvalidRequest(
          'Provide your password and a verified Google credential.',
        );
      }
      const body = await linkGoogleAccount({
        database,
        userId: identity.id,
        role: identity.role,
        verifyIdToken: verifyGoogleIdToken,
        input: payload.data,
        clock,
      });
      response.status(200).json(body);
    },
  );
  return router;
}
