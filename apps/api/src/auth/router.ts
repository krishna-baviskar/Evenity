import type { RegistrationResponse } from '@evenity/contracts';
import { json, Router } from 'express';

import type { PrismaClient } from '../generated/prisma/client.ts';
import { InvalidRequest } from '../http/errors.ts';
import { registerCustomer } from './register-customer.ts';
import { registrationSchema } from './registration-schema.ts';

export function createAuthRouter(database: PrismaClient) {
  const router = Router();
  router.post(
    '/register',
    json({ limit: '8kb' }),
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
  return router;
}
