import { EmailConflict } from '../auth/errors.ts';
import {
  InvalidAdministratorInput,
  provisionAdministrator,
} from '../auth/provision-admin.ts';
import { createUser } from '../auth/user-repository.ts';
import { createDatabase } from '../database.ts';

async function main() {
  const [name, email, ...extra] = process.argv.slice(2);
  const password = process.env.EVENITY_ADMIN_PASSWORD;
  delete process.env.EVENITY_ADMIN_PASSWORD;

  try {
    if (extra.length) throw new InvalidAdministratorInput();
    const database = createDatabase(process.env.DATABASE_URL ?? '');
    try {
      await provisionAdministrator({ name, email, password }, (account) =>
        createUser(database, account),
      );
    } finally {
      await database.$disconnect();
    }
    console.info('Administrator account created.');
  } catch (error) {
    if (error instanceof InvalidAdministratorInput) {
      console.error(
        'Provide a valid name and email, and supply EVENITY_ADMIN_PASSWORD through the environment.',
      );
    } else if (error instanceof EmailConflict) {
      console.error(
        'An account already uses that email. Existing accounts are preserved.',
      );
    } else {
      console.error(
        'Unable to provision the administrator. Check database configuration and migrations.',
      );
    }
    process.exitCode = 1;
  }
}

await main();
