import { parseImportArgs, renderImportHelp } from '../catalogue/cli-args.ts';
import { runCatalogueImport } from '../catalogue/import-movies.ts';
import { resolveProductionDatabaseUrl } from '../catalogue/safety.ts';
import { createDatabase } from '../database.ts';
import {
  createTmdbClient,
  resolveTmdbConfig,
} from '../integrations/tmdb/client.ts';

async function main() {
  try {
    const args = parseImportArgs(process.argv.slice(2));
    if (args.help) {
      console.info(renderImportHelp());
      return;
    }

    const dbUrl = resolveProductionDatabaseUrl(process.env);
    const tmdbClient =
      args.movies > 0
        ? (() => {
            const cfg = resolveTmdbConfig(process.env);
            return createTmdbClient({
              token: cfg.token,
              authMode: cfg.authMode,
            });
          })()
        : undefined;

    const database = createDatabase(dbUrl);
    try {
      const result = await runCatalogueImport({
        database,
        connectionString: dbUrl,
        tmdbClient,
        moviesTarget: args.movies,
        demoEventsTarget: args.demoEvents,
        region: args.region,
        cities: args.cities,
        rollPastScreenings: args.rollPastScreenings,
        apply: args.apply,
      });

      console.info(JSON.stringify(result, null, 2));
      if (result.apply && result.applied.failedBatches > 0) {
        process.exitCode = 1;
      }
    } finally {
      await database.$disconnect();
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Catalogue import failed.';
    console.error(message);
    process.exitCode = 1;
  }
}

await main();
