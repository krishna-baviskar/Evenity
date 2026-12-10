import request from 'supertest';
import { expect, test } from 'vitest';

import { createApp } from '../src/app.ts';

test('the API health endpoint responds with JSON', async () => {
  const response = await request(createApp())
    .get('/api/health')
    .expect('Content-Type', /application\/json/)
    .expect(200);

  expect(response.body).toEqual({ status: 'ok' });
});
