import type { PublicUser } from '@evenity/contracts';

import { hashPassword } from './passwords.ts';
import { registrationSchema } from './registration-schema.ts';
import type { NewUser } from './user-repository.ts';

export class InvalidAdministratorInput extends Error {}

export async function provisionAdministrator(
  input: unknown,
  save: (account: NewUser) => Promise<PublicUser>,
): Promise<PublicUser> {
  const parsed = registrationSchema.safeParse(input);
  if (!parsed.success) throw new InvalidAdministratorInput();

  const { name, email, password } = parsed.data;
  const passwordHash = await hashPassword(password);
  return save({ name, email, passwordHash, role: 'ADMIN' });
}
