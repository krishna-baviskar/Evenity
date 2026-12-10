import { hash } from '@node-rs/argon2';

import type { PrismaClient } from '../generated/prisma/client.ts';
import type { RegistrationInput } from './registration-schema.ts';
import { createCustomer } from './user-repository.ts';

export async function registerCustomer(
  database: PrismaClient,
  { name, email, password }: RegistrationInput,
) {
  // The hasher defaults to Argon2id and generates a random salt.
  const passwordHash = await hash(password, {
    memoryCost: 19_456,
    timeCost: 2,
    parallelism: 1,
  });

  return createCustomer(database, { name, email, passwordHash });
}
