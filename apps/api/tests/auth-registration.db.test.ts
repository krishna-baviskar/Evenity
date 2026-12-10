import request from 'supertest';
import { test } from 'vitest';

import { createApp } from '../src/app.ts';

test('registers a customer with valid account details', async () => {
  await request(createApp())
    .post('/api/auth/register')
    .send({
      name: 'Test Customer',
      email: 'customer@example.test',
      password: 'a-passphrase-for-testing',
    })
    .expect(201);
});
