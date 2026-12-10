import type { RegistrationResponse } from '@evenity/contracts';
import { json, Router } from 'express';

import type { PrismaClient } from '../generated/prisma/client.ts';
import { InvalidRequest } from '../http/errors.ts';
import { login } from './login.ts';
import { loginSchema } from './login-schema.ts';
import { limitAuthRequests } from './rate-limit.ts';
import { registerCustomer } from './register-customer.ts';
import { registrationSchema } from './registration-schema.ts';
import type { Clock, createJwtService } from './tokens.ts';
import { findUserCredentials } from './user-repository.ts';

export function createAuthRouter(
  database: PrismaClient,
  tokens: ReturnType<typeof createJwtService>,
  clock: Clock = () => new Date(),
) {
  const router = Router();
  const parseJson = json({ limit: '8kb' });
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
  return router;
}
