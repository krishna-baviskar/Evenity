import type { PublicUser } from '@evenity/contracts';

import type { PrismaClient } from '../generated/prisma/client.ts';

interface NewCustomer {
  name: string;
  email: string;
  passwordHash: string;
}

export function createCustomer(
  database: PrismaClient,
  { name, email, passwordHash }: NewCustomer,
): Promise<PublicUser> {
  return database.user.create({
    data: { name, email, passwordHash, role: 'CUSTOMER' },
    select: { id: true, name: true, email: true, role: true },
  });
}
