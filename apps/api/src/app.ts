import type { HealthResponse } from '@evenity/contracts';
import express from 'express';

import { createAuthentication } from './auth/access.ts';
import type { GoogleIdTokenVerifier } from './auth/google.ts';
import { createAuthRouter } from './auth/router.ts';
import { createJwtService, type Clock, type JwtConfig } from './auth/tokens.ts';
import { findUserIdentity } from './auth/user-repository.ts';
import { createPersonalBookingRouter } from './bookings/router.ts';
import { createHoldsRouter } from './bookings/holds.ts';
import { createAdminOperationsRouter } from './commerce/admin-operations.ts';
import {
  createCheckoutRouter,
  createPaymentsRouter,
} from './commerce/checkout-payments.ts';
import {
  createCouponRouter,
  createFoodRouter,
} from './commerce/food-coupons.ts';
import {
  createNotificationsRouter,
  createTicketsRouter,
} from './commerce/tickets-engagement.ts';
import { createEventRouter } from './events/router.ts';
import { createPublicEventRouter } from './events/public-router.ts';
import type { PrismaClient } from './generated/prisma/client.ts';
import { createCors } from './http/cors.ts';
import { handleApiError } from './http/errors.ts';
import { createVenueRouter } from './venues/router.ts';

interface AppOptions {
  database: PrismaClient;
  jwt: JwtConfig;
  clock?: Clock;
  corsOrigin?: string | undefined;
  googleClientId?: string | undefined;
  verifyGoogleIdToken?: GoogleIdTokenVerifier | undefined;
}

export function createApp(options?: AppOptions) {
  const app = express();
  app.disable('x-powered-by');
  app.use((_request, response, next) => {
    response.set('X-Content-Type-Options', 'nosniff');
    next();
  });
  if (options?.corsOrigin) {
    app.use(
      createCors(options.corsOrigin, (path) =>
        /^\/api\/(?:events\/[^/]+(?:\/(?:favourite|venue|pricing|publication))?|venues\/[^/]+|holds\/[^/]+|food-products\/[^/]+)\/?$/i.test(
          path,
        )
          ? 'GET, POST, PUT, DELETE'
          : 'GET, POST',
      ),
    );
  }

  app.get('/api/health', (_request, response) => {
    const body: HealthResponse = { status: 'ok' };
    response.json(body);
  });

  if (options) {
    const tokens = createJwtService(options.jwt, options.clock);
    app.use(
      '/api/auth',
      createAuthRouter(options.database, tokens, options.clock, {
        corsOrigin: options.corsOrigin,
        googleClientId: options.googleClientId,
        verifyGoogleIdToken: options.verifyGoogleIdToken,
      }),
    );
    app.use(
      '/api/public/events',
      createPublicEventRouter(options.database, options.clock),
    );
    app.use(
      '/api/events',
      createEventRouter(
        options.database,
        tokens,
        options.clock,
        options.jwt.key,
      ),
    );
    app.use('/api/venues', createVenueRouter(options.database, tokens));
    app.use(
      '/api/holds',
      createHoldsRouter(options.database, tokens, options.clock),
    );
    app.use('/api/food-products', createFoodRouter(options.database, tokens));
    app.use(
      '/api/coupons',
      createCouponRouter(options.database, tokens, options.clock),
    );
    app.use(
      '/api/checkout',
      createCheckoutRouter(
        options.database,
        tokens,
        options.jwt,
        options.clock,
      ),
    );
    app.use(
      '/api/payments',
      createPaymentsRouter(
        options.database,
        tokens,
        options.jwt,
        options.clock,
      ),
    );
    app.use('/api/tickets', createTicketsRouter(options.database, tokens));
    app.use(
      '/api/notifications',
      createNotificationsRouter(options.database, tokens, options.clock),
    );
    app.use(
      '/api/admin',
      createAdminOperationsRouter(
        options.database,
        tokens,
        options.jwt,
        options.clock,
      ),
    );
    app.use(
      '/api/bookings',
      createAuthentication(tokens.verify, (id) =>
        findUserIdentity(options.database, id),
      ),
      createPersonalBookingRouter(options.database, options.clock),
    );
  }
  app.use(handleApiError);

  return app;
}
