import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { verify } from '@node-rs/argon2';
import { afterAll, beforeAll, expect, test } from 'vitest';

import { createMigratedTestDatabase } from './test-postgres.ts';

let postgres: Awaited<ReturnType<typeof createMigratedTestDatabase>>;
const run = promisify(execFile);
const password = '  Operator fixture passphrase 🔐  ';
const workspace = fileURLToPath(new URL('../../../', import.meta.url));

beforeAll(async () => {
  postgres = await createMigratedTestDatabase();
});

afterAll(async () => {
  await postgres?.close();
});

async function provision(email: string, credential = password) {
  try {
    const { stdout, stderr } = await run(
      process.execPath,
      ['--run', 'admin:provision', '--', 'Operator Fixture', email],
      {
        cwd: workspace,
        env: {
          ...process.env,
          DATABASE_URL: postgres.connectionString,
          EVENITY_ADMIN_PASSWORD: credential,
        },
        timeout: 20_000,
      },
    );
    return { code: 0, output: stdout + stderr };
  } catch (error) {
    if (
      error instanceof Error &&
      'code' in error &&
      typeof error.code === 'number'
    ) {
      const stdout =
        'stdout' in error && typeof error.stdout === 'string'
          ? error.stdout
          : '';
      const stderr =
        'stderr' in error && typeof error.stderr === 'string'
          ? error.stderr
          : '';
      return { code: error.code, output: stdout + stderr };
    }
    throw error;
  }
}

test('the operator command provisions a normalized administrator with an Argon2id hash', async () => {
  const result = await provision('  Operator@Example.Test  ');
  expect(result.code).toBe(0);
  expect(result.output.includes(password)).toBe(false);

  const account = await postgres.database.user.findUniqueOrThrow({
    where: { email: 'operator@example.test' },
  });
  expect(account.name).toBe('Operator Fixture');
  expect(account.role).toBe('ADMIN');
  expect(account.passwordHash.startsWith('$argon2id$')).toBe(true);
  expect(await verify(account.passwordHash, password)).toBe(true);
  expect(result.output.includes(account.passwordHash)).toBe(false);
}, 25_000);
