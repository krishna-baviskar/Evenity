import { runCatalogueCheck } from '../catalogue/check-catalogue.ts';
import { hasHelpFlag, renderCheckHelp } from '../catalogue/cli-args.ts';
import { resolveProductionDatabaseUrl } from '../catalogue/safety.ts';
import { createDatabase } from '../database.ts';
import {
  createTmdbClient,
  resolveTmdbConfig,
} from '../integrations/tmdb/client.ts';

async function main() {
  try {
    if (hasHelpFlag(process.argv.slice(2))) {
      console.info(renderCheckHelp());
      return;
    }

    const dbUrl = resolveProductionDatabaseUrl(process.env);
    const tmdbConfig = resolveTmdbConfig(process.env);
    const tmdbClient = createTmdbClient({
      token: tmdbConfig.token,
      authMode: tmdbConfig.authMode,
    });

    const database = createDatabase(dbUrl);
    try {
      const report = await runCatalogueCheck({
        database,
        connectionString: dbUrl,
        tmdbClient,
        tmdbTokenSource: tmdbConfig.sourceKey,
        tmdbAuthMode: tmdbConfig.authMode,
      });
      console.info(JSON.stringify(report, null, 2));
      process.exitCode = report.ok ? 0 : 1;
    } finally {
      await database.$disconnect();
    }
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'Catalogue preflight check failed.';
    console.error(message);
    process.exitCode = 1;
  }
}

await main();
