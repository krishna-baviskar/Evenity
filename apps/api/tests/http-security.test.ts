import request from 'supertest';
import { afterAll, expect, test } from 'vitest';

import { createApp } from '../src/app.ts';
import { createDatabase } from '../src/database.ts';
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
