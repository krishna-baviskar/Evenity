import { expect, test } from 'vitest';

import { registrationSchema } from '../src/auth/registration-schema.ts';

test('normalizes public fields while preserving every password character', () => {
  const password = '  Example phrase 🔐  ';
  expect(
    registrationSchema.parse({
      name: '  Customer  ',
      email: '  USER@Example.Test  ',
      password,
    }),
  ).toEqual({ name: 'Customer', email: 'user@example.test', password });
});

test('accepts passwords at both documented length boundaries', () => {
  for (const length of [15, 128]) {
    expect(
      registrationSchema.safeParse({
        name: 'Customer',
        email: 'user@example.test',
        password: 'x'.repeat(length),
      }).success,
    ).toBe(true);
  }
});
