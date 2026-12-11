import { auditBookingIntegrity } from '../bookings/integrity-audit.ts';
import { createDatabase } from '../database.ts';

async function main() {
  try {
    const database = createDatabase(process.env.DATABASE_URL ?? '');
    let report;
    try {
      report = await auditBookingIntegrity(database);
    } finally {
      await database.$disconnect();
    }

    console.info(JSON.stringify(report));
    process.exitCode = report.ok ? 0 : 1;
  } catch {
    console.error(
      'Unable to audit booking integrity. Check the database connection, schema and read permissions.',
    );
    process.exitCode = 2;
  }
}

await main();
