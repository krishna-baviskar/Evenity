import type { PublicUser } from '@evenity/contracts';
import { z } from 'zod';

import { Prisma, type PrismaClient } from '../generated/prisma/client.ts';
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

export async function createCustomer(
  database: PrismaClient,
  { name, email, passwordHash }: NewCustomer,
): Promise<PublicUser> {
  try {
    return await database.user.create({
      data: { name, email, passwordHash, role: 'CUSTOMER' },
      select: { id: true, name: true, email: true, role: true },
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
