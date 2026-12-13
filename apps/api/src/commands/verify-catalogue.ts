import { hasHelpFlag, renderVerifyHelp } from '../catalogue/cli-args.ts';
import {
  resolveProductionDatabaseUrl,
  sanitizeDatabaseConnectionInfo,
} from '../catalogue/safety.ts';
import { verifyCatalogue } from '../catalogue/verify-catalogue.ts';
import { createDatabase } from '../database.ts';

async function main() {
  try {
    if (hasHelpFlag(process.argv.slice(2))) {
      console.info(renderVerifyHelp());
      return;
    }

    const dbUrl = resolveProductionDatabaseUrl(process.env);
    const dbInfo = sanitizeDatabaseConnectionInfo(dbUrl);
    const database = createDatabase(dbUrl);
    try {
      const report = await verifyCatalogue(database);
      console.info(JSON.stringify({ database: dbInfo, ...report }, null, 2));
      const ok =
        report.bookingIntegrity.ok &&
        report.duplicateEventCount === 0 &&
        report.invalidScheduledDateCount === 0;
      process.exitCode = ok ? 0 : 1;
    } finally {
      await database.$disconnect();
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Catalogue verification failed.';
    console.error(message);
    process.exitCode = 1;
  }
}

await main();
