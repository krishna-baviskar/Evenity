import type { RequestHandler } from 'express';

import { RateLimitExceeded } from './errors.ts';
import type { Clock } from './tokens.ts';

const windowMs = 60_000;
const maxAddresses = 10_000;

export function limitAuthRequests(limit: number, clock: Clock): RequestHandler {
  const attempts = new Map<string, number>();
  let resetAt = Number.NEGATIVE_INFINITY;

  return (request, response, next) => {
    const now = clock().getTime();
    if (now >= resetAt) {
      attempts.clear();
      resetAt = now + windowMs;
    }

    const address = request.socket.remoteAddress ?? 'unknown';
    const count = attempts.get(address) ?? 0;
    if (count >= limit || (count === 0 && attempts.size >= maxAddresses)) {
      response.set('Retry-After', String(Math.ceil((resetAt - now) / 1000)));
      throw new RateLimitExceeded();
    }

    attempts.set(address, count + 1);
    next();
  };
}
