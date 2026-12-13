import { parseSyncArgs, renderSyncHelp } from '../catalogue/cli-args.ts';
import {
  resolveProductionDatabaseUrl,
  sanitizeDatabaseConnectionInfo,
} from '../catalogue/safety.ts';
import { synchronizeTmdbCatalogue } from '../catalogue/synchronize-metadata.ts';
import { createDatabase } from '../database.ts';
import {
  createTmdbClient,
  resolveTmdbConfig,
} from '../integrations/tmdb/client.ts';

async function main() {
  try {
    const args = parseSyncArgs(process.argv.slice(2));
    if (args.help) {
      console.info(renderSyncHelp());
      return;
    }

    const dbUrl = resolveProductionDatabaseUrl(process.env);
    const dbInfo = sanitizeDatabaseConnectionInfo(dbUrl);
    const tmdbConfig = resolveTmdbConfig(process.env);
    const tmdbClient = createTmdbClient({
      token: tmdbConfig.token,
      authMode: tmdbConfig.authMode,
    });

    const database = createDatabase(dbUrl);
    try {
      const result = await synchronizeTmdbCatalogue({
        database,
        tmdbClient,
        limit: args.limit,
        apply: args.apply,
      });
      console.info(JSON.stringify({ database: dbInfo, ...result }, null, 2));
      if (result.failedMovieIds.length > 0) {
        process.exitCode = 1;
      }
    } finally {
      await database.$disconnect();
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Catalogue sync failed.';
    console.error(message);
    process.exitCode = 1;
  }
}

await main();
