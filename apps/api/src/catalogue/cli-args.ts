export interface ParsedImportArgs {
  help: boolean;
  movies: number;
  demoEvents: number;
  region: string;
  cities: string[] | undefined;
  rollPastScreenings: boolean;
  apply: boolean;
}

export interface ParsedSyncArgs {
  help: boolean;
  limit: number | undefined;
  apply: boolean;
}

function parseNonNegativeInt(raw: string, flag: string): number {
  if (!/^\d+$/.test(raw.trim())) {
    throw new Error(`${flag} must be a whole non-negative integer.`);
  }
  const n = Number(raw.trim());
  if (!Number.isSafeInteger(n) || n < 0 || n > 10_000) {
    throw new Error(`${flag} must be between 0 and 10000.`);
  }
  return n;
}

function readNextValue(
  argv: readonly string[],
  index: number,
  flag: string,
): string {
  const value = argv[index + 1];
  if (!value || value.startsWith('--')) {
    throw new Error(`Missing value for ${flag}.`);
  }
  return value;
}

export function parseImportArgs(argv: readonly string[]): ParsedImportArgs {
  let help = false;
  let movies: number | undefined;
  let demoEvents: number | undefined;
  let limit: number | undefined;
  let region = 'IN';
  let cities: string[] | undefined;
  let rollPastScreenings = false;
  let hasDryRun = false;
  let hasApply = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    if (arg === '--') continue;
    if (arg === '--help' || arg === '-h') {
      help = true;
      continue;
    }
    if (arg === '--dry-run') {
      hasDryRun = true;
      continue;
    }
    if (arg === '--apply') {
      hasApply = true;
      continue;
    }
    if (arg === '--roll-past-screenings') {
      rollPastScreenings = true;
      continue;
    }
    if (arg === '--movies') {
      movies = parseNonNegativeInt(readNextValue(argv, i, arg), arg);
      i += 1;
      continue;
    }
    if (arg === '--demo-events') {
      demoEvents = parseNonNegativeInt(readNextValue(argv, i, arg), arg);
      i += 1;
      continue;
    }
    if (arg === '--limit') {
      limit = parseNonNegativeInt(readNextValue(argv, i, arg), arg);
      i += 1;
      continue;
    }
    if (arg === '--region') {
      const value = readNextValue(argv, i, arg).trim().toUpperCase();
      if (!/^[A-Z]{2}$/.test(value)) {
        throw new Error(
          '--region must be a two-letter ISO country code (e.g. IN).',
        );
      }
      region = value;
      i += 1;
      continue;
    }
    if (arg === '--cities') {
      const raw = readNextValue(argv, i, arg);
      cities = raw
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);
      if (cities.length === 0) {
        throw new Error('--cities must contain at least one city name.');
      }
      i += 1;
      continue;
    }
    throw new Error(`Unknown argument "${arg}". Run with --help for usage.`);
  }

  if (hasDryRun && hasApply) {
    throw new Error(
      'Cannot combine --dry-run and --apply in the same invocation.',
    );
  }

  const resolvedMovies =
    movies !== undefined ? movies : limit !== undefined ? limit : 200;
  const resolvedDemoEvents =
    demoEvents !== undefined ? demoEvents : limit !== undefined ? limit : 160;

  return {
    help,
    movies:
      limit !== undefined && movies !== undefined
        ? Math.min(movies, limit)
        : resolvedMovies,
    demoEvents:
      limit !== undefined && demoEvents !== undefined
        ? Math.min(demoEvents, limit)
        : resolvedDemoEvents,
    region,
    cities,
    rollPastScreenings,
    apply: hasApply && !hasDryRun,
  };
}

export function parseSyncArgs(argv: readonly string[]): ParsedSyncArgs {
  let help = false;
  let limit: number | undefined;
  let hasDryRun = false;
  let hasApply = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    if (arg === '--') continue;
    if (arg === '--help' || arg === '-h') {
      help = true;
      continue;
    }
    if (arg === '--dry-run') {
      hasDryRun = true;
      continue;
    }
    if (arg === '--apply') {
      hasApply = true;
      continue;
    }
    if (arg === '--limit') {
      limit = parseNonNegativeInt(readNextValue(argv, i, arg), arg);
      i += 1;
      continue;
    }
    throw new Error(`Unknown argument "${arg}". Run with --help for usage.`);
  }

  if (hasDryRun && hasApply) {
    throw new Error(
      'Cannot combine --dry-run and --apply in the same invocation.',
    );
  }

  return {
    help,
    limit,
    apply: hasApply && !hasDryRun,
  };
}

export function hasHelpFlag(argv: readonly string[]): boolean {
  for (const arg of argv) {
    if (arg === '--') continue;
    if (arg === '--help' || arg === '-h') return true;
    throw new Error(`Unknown argument "${arg}". Run with --help for usage.`);
  }
  return false;
}

export function renderImportHelp(): string {
  return [
    'Evenity Catalogue Importer',
    '',
    'Usage:',
    '  npm run catalogue:dry-run -- [options]',
    '  npm run catalogue:import -- [options]',
    '',
    'Options:',
    '  --movies <count>          Number of unique TMDB movies to discover (default: 200)',
    '  --demo-events <count>     Number of fictional live events to generate (default: 160)',
    '  --limit <count>           Shortcut capping both movies and demo-events for small runs',
    '  --region <ISO-2>          TMDB discovery region (default: IN)',
    '  --cities <csv>            Comma-separated cities (e.g. Mumbai,Pune)',
    '  --roll-past-screenings    Create new future screenings if prior demo slots have passed',
    '  --dry-run                 Plan import and report estimates with zero DB mutations (default)',
    '  --apply                   Execute bounded batch writes against the target database',
    '  --help, -h                Show this help message',
  ].join('\n');
}

export function renderSyncHelp(): string {
  return [
    'Evenity TMDB Metadata Synchronizer',
    '',
    'Usage:',
    '  npm run catalogue:sync -- [options]',
    '',
    'Options:',
    '  --limit <count>           Maximum number of TMDB movie titles to refresh',
    '  --dry-run                 Preview metadata updates without DB writes (default)',
    '  --apply                   Persist safe metadata updates preserving admin overrides',
    '  --help, -h                Show this help message',
  ].join('\n');
}

export function renderCheckHelp(): string {
  return [
    'Evenity Catalogue Readiness Check',
    '',
    'Usage:',
    '  npm run catalogue:check',
    '',
    'Validates environment variables, TMDB authentication, PostgreSQL connectivity,',
    '24-table schema compatibility, sanitized database target, supported categories,',
    'venue templates, and required importer permissions.',
  ].join('\n');
}

export function renderVerifyHelp(): string {
  return [
    'Evenity Catalogue Verification Audit',
    '',
    'Usage:',
    '  npm run catalogue:verify',
    '',
    'Runs read-only counts, artwork/duplicate/schedule checks, and booking integrity audit.',
  ].join('\n');
}
