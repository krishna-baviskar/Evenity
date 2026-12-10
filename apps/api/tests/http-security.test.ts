import express from 'express';
import request from 'supertest';
import { afterAll, expect, test, vi } from 'vitest';

import { createApp } from '../src/app.ts';
import { createDatabase } from '../src/database.ts';
import { handleApiError } from '../src/http/errors.ts';
import { testClock, testJwt } from './test-auth.ts';

const database = createDatabase('postgresql://127.0.0.1:1/evenity_test');
afterAll(async () => database.$disconnect());

test('CORS permits the configured browser origin and withholds access for other origins', async () => {
  const corsOrigin = 'https://tickets.example.test';
  const options = { database, jwt: testJwt, clock: testClock, corsOrigin };
  const api = request(createApp(options));
  await api
    .options('/api/auth/login')
    .set('Origin', corsOrigin)
    .set('Access-Control-Request-Method', 'POST')
    .set('Access-Control-Request-Headers', 'authorization, content-type')
    .expect(204)
    .expect('Access-Control-Allow-Origin', corsOrigin)
    .expect('Access-Control-Allow-Methods', 'GET, POST')
    .expect('Access-Control-Allow-Headers', 'Authorization, Content-Type')
    .expect('Vary', 'Origin');
  const denied = await api
    .get('/api/health')
    .set('Origin', corsOrigin + '.another.test')
    .expect(200);
  expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  const sameOrigin = await request(createApp())
    .get('/api/health')
    .set('Origin', corsOrigin)
    .expect(200);
  expect(sameOrigin.headers['access-control-allow-origin']).toBeUndefined();
});

test('authentication responses prevent caching and MIME sniffing', async () => {
  const api = request(createApp({ database, jwt: testJwt, clock: testClock }));
  await api
    .post('/api/auth/login')
    .send({})
    .expect(400)
    .expect('Cache-Control', 'no-store')
    .expect('X-Content-Type-Options', 'nosniff');
  await api
    .get('/api/health')
    .expect(200)
    .expect('X-Content-Type-Options', 'nosniff');
});

test.each(['PUT', 'DELETE'])(
  'the configured origin can preflight event %s without a bearer token',
  async (method) => {
    const corsOrigin = 'https://tickets.example.test';
    const api = request(createApp({ database, jwt: testJwt, corsOrigin }));
    const path = '/api/events/2c59911f-b286-4b49-921c-7e63d41a1c0d';
    await api
      .options(path)
      .set('Origin', corsOrigin)
      .set('Access-Control-Request-Method', method)
      .set('Access-Control-Request-Headers', 'authorization, content-type')
      .expect(204)
      .expect('Access-Control-Allow-Origin', corsOrigin)
      .expect(
        'Access-Control-Allow-Methods',
        /\bGET\b.*\bPOST\b.*\bPUT\b.*\bDELETE\b/,
      )
      .expect('Access-Control-Allow-Headers', 'Authorization, Content-Type')
      .expect('Vary', 'Origin');

    const denied = await api
      .options(path)
      .set('Origin', 'https://another.example.test')
      .set('Access-Control-Request-Method', method)
      .expect(401);
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  },
);

test('unexpected errors return a generic envelope and log only a server-generated reference', async () => {
  const privateDetail = 'private diagnostic fixture with SELECT password_hash';
  const app = express();
  app.get('/failure', () => {
    throw new Error(privateDetail);
  });
  app.use(handleApiError);

  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  try {
    const response = await request(app)
      .get('/failure')
      .set('X-Request-ID', 'untrusted-client-id')
      .expect(500);
    expect(response.body).toEqual({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred.',
      },
    });
    const requestId = response.headers['x-request-id'];
    expect(requestId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(log).toHaveBeenCalledExactlyOnceWith('Unhandled API error', {
      requestId,
    });
    expect(response.text.includes(privateDetail)).toBe(false);
  } finally {
    log.mockRestore();
  }
});

test('CORS configuration rejects a malformed origin, non-web scheme or path', () => {
  for (const corsOrigin of [
    'invalid-origin',
    'ftp://tickets.example.test',
    'https://tickets.example.test/login',
  ]) {
    expect(() => createApp({ database, jwt: testJwt, corsOrigin })).toThrow(
      /CORS_ALLOWED_ORIGIN/,
    );
  }
});

test('registration has a separate five-request budget before body validation', async () => {
  const api = request(createApp({ database, jwt: testJwt, clock: testClock }));
  for (let attempt = 0; attempt < 5; attempt++) {
    await api.post('/api/auth/register').send({}).expect(400);
  }
  await api
    .post('/api/auth/register')
    .send({})
    .expect(429)
    .expect('Retry-After', '60');
  await api.post('/api/auth/login').send({}).expect(400);
});
