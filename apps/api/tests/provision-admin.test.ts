import { expect, test, vi } from 'vitest';

import { verifyPassword } from '../src/auth/passwords.ts';
import {
  InvalidAdministratorInput,
  provisionAdministrator,
} from '../src/auth/provision-admin.ts';
import type { NewUser } from '../src/auth/user-repository.ts';

test('provisioning validates the operator input before calling persistence', async () => {
  const save = vi.fn();
  await expect(
    provisionAdministrator(
      { name: 'Operator', email: 'invalid', password: 'short' },
      save,
    ),
  ).rejects.toBeInstanceOf(InvalidAdministratorInput);
  expect(save).not.toHaveBeenCalled();
});

test('provisioning sends a normalized ADMIN and a usable hash to persistence', async () => {
  const password = '  Provisioning fixture  ';
  const user = {
    id: '6858cedf-08d1-44a2-ba24-045d0beecf6a',
    name: 'Operator',
    email: 'operator@example.test',
    role: 'ADMIN',
  } as const;
  const save = vi.fn(async (account: NewUser) => {
    expect(account.role).toBe(user.role);
    expect(account.email).toBe(user.email);
    expect(account.name).toBe(user.name);
    if (!account.passwordHash) throw new Error('Expected passwordHash');
    expect(await verifyPassword(account.passwordHash, password)).toBe(true);
    return user;
  });
  await expect(
    provisionAdministrator(
      { name: ' Operator ', email: ' OPERATOR@Example.Test ', password },
      save,
    ),
  ).resolves.toEqual(user);
  expect(save).toHaveBeenCalledTimes(1);
});
