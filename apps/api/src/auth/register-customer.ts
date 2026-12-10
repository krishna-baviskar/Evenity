import type { PrismaClient } from '../generated/prisma/client.ts';
import { hashPassword } from './passwords.ts';
import type { RegistrationInput } from './registration-schema.ts';
import { createCustomer } from './user-repository.ts';

export async function registerCustomer(
  database: PrismaClient,
  { name, email, password }: RegistrationInput,
) {
  const passwordHash = await hashPassword(password);

  return createCustomer(database, { name, email, passwordHash });
}
