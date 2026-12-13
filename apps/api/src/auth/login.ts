import { randomBytes } from 'node:crypto';

import type { LoginResponse, PublicUser } from '@evenity/contracts';

import { InvalidCredentials } from './errors.ts';
import type { LoginInput } from './login-schema.ts';
import { hashPassword, verifyPassword } from './passwords.ts';
import type { CredentialUser } from './user-repository.ts';

let dummyHash: Promise<string> | undefined;

function getDummyHash() {
  dummyHash ??= hashPassword(randomBytes(32).toString('base64url')).catch(
    (error: unknown) => {
      dummyHash = undefined;
      throw error;
    },
  );
  return dummyHash;
}

export async function login(
  { email, password }: LoginInput,
  findUser: (email: string) => Promise<CredentialUser | null>,
  issueToken: (user: PublicUser) => Promise<string>,
): Promise<LoginResponse> {
  const [account, fallbackHash] = await Promise.all([
    findUser(email),
    getDummyHash(),
  ]);
  const matches = await verifyPassword(
    account?.passwordHash ?? fallbackHash,
    password,
  );
  if (
    !account ||
    account.disabledAt ||
    account.passwordHash === null ||
    !matches
  ) {
    throw new InvalidCredentials();
  }

  const { id, name, email: storedEmail, role } = account;
  const user: PublicUser = { id, name, email: storedEmail, role };
  return { token: await issueToken(user), user };
}
