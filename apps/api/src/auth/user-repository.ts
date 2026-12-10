import type { PublicUser } from '@evenity/contracts';
import { z } from 'zod';

import { Prisma, type PrismaClient } from '../generated/prisma/client.ts';
import type { AuthenticatedIdentity } from './access.ts';
import { EmailConflict } from './errors.ts';

const emailConflict = z.object({
  driverAdapterError: z.object({
    cause: z.object({
      constraint: z.object({ index: z.literal('users_email_key') }),
    }),
  }),
});

interface NewCustomer {
  name: string;
  email: string;
  passwordHash: string;
}

const publicUserFields = {
  id: true,
  name: true,
  email: true,
  role: true,
} as const;

export interface CredentialUser extends PublicUser {
  passwordHash: string;
}

export function findUserIdentity(
  database: PrismaClient,
  id: string,
): Promise<AuthenticatedIdentity | null> {
  return database.user.findUnique({
    where: { id },
    select: { id: true, role: true },
  });
}

export function findUserCredentials(
  database: PrismaClient,
  email: string,
): Promise<CredentialUser | null> {
  return database.user.findUnique({
    where: { email },
    select: { ...publicUserFields, passwordHash: true },
  });
}

export async function createCustomer(
  database: PrismaClient,
  { name, email, passwordHash }: NewCustomer,
): Promise<PublicUser> {
  try {
    return await database.user.create({
      data: { name, email, passwordHash, role: 'CUSTOMER' },
      select: publicUserFields,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002' &&
      emailConflict.safeParse(error.meta).success
    ) {
      throw new EmailConflict();
    }
    throw error;
  }
}
