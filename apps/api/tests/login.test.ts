import { expect, test, vi } from 'vitest';

import { InvalidCredentials } from '../src/auth/errors.ts';
import { login } from '../src/auth/login.ts';
import { loginSchema } from '../src/auth/login-schema.ts';
import { hashPassword, verifyPassword } from '../src/auth/passwords.ts';

const user = {
  id: 'd9431952-17a9-40ac-8958-e9222f962fe4',
  name: 'Login Fixture',
  email: 'login@example.test',
  role: 'CUSTOMER',
} as const;
const password = '  Login phrase 🔐  ';

test('validates and normalizes login independently of HTTP', () => {
  expect(
    loginSchema.parse({ email: ' LOGIN@Example.Test ', password }),
  ).toEqual({ email: user.email, password });
  expect(
    loginSchema.safeParse({ email: user.email, password: '' }).success,
  ).toBe(false);
});

test('the shared password helper hashes with Argon2id and preserves significant spaces', async () => {
  const hash = await hashPassword(password);
  expect(hash.startsWith('$argon2id$v=19$m=19456,t=2,p=1$')).toBe(true);
  expect(await verifyPassword(hash, password)).toBe(true);
  expect(await verifyPassword(hash, password.trim())).toBe(false);
});

test('the login service gives the signer only the public account', async () => {
  const account = { ...user, passwordHash: await hashPassword(password) };
  const find = vi.fn(async () => account);
  const issue = vi.fn(async () => 'test-token');
  await expect(
    login({ email: user.email, password }, find, issue),
  ).resolves.toEqual({ token: 'test-token', user });
  expect(find).toHaveBeenCalledWith(user.email);
  expect(issue).toHaveBeenCalledWith(user);
});

test('the login service never signs for absent users or mismatched passwords', async () => {
  const account = { ...user, passwordHash: await hashPassword(password) };
  const issue = vi.fn(async () => 'test-token');
  for (const candidate of [null, account]) {
    await expect(
      login(
        { email: user.email, password: 'incorrect' },
        async () => candidate,
        issue,
      ),
    ).rejects.toBeInstanceOf(InvalidCredentials);
  }
  expect(issue).not.toHaveBeenCalled();
});
