import { createHash } from 'node:crypto';

import { TmdbNotFoundError, type TmdbClient } from './client.ts';
import {
  buildTmdbImageUrls,
  selectImageSizes,
  type TmdbImageSelection,
} from './images.ts';
import type {
  NormalizedTmdbMovie,
  TmdbMovieDetails,
  TmdbMovieSummary,
} from './types.ts';

export const DEFAULT_TMDB_LANGUAGES = [
  'hi',
  'en',
  'mr',
  'ta',
  'te',
  'ml',
  'kn',
  'bn',
] as const;

const LANGUAGE_NAMES: Readonly<Record<string, string>> = {
  hi: 'Hindi',
  en: 'English',
  mr: 'Marathi',
  ta: 'Tamil',
  te: 'Telugu',
  ml: 'Malayalam',
  kn: 'Kannada',
  bn: 'Bengali',
  pa: 'Punjabi',
  gu: 'Gujarati',
  or: 'Odia',
  as: 'Assamese',
  ur: 'Urdu',
  ja: 'Japanese',
  ko: 'Korean',
  fr: 'French',
  es: 'Spanish',
  de: 'German',
};

const languageDisplayNames = new Intl.DisplayNames(['en'], {
  type: 'language',
});

export function mapOriginalLanguage(code: string | null | undefined): string {
  const clean = code?.trim().toLowerCase();
  if (!clean) return 'International';
  if (LANGUAGE_NAMES[clean]) return LANGUAGE_NAMES[clean];
  try {
    const resolved = languageDisplayNames.of(clean);
    if (resolved && resolved.toLowerCase() !== clean) {
      return resolved.slice(0, 100);
    }
  } catch {
    /* Fall back when ISO code is unsupported. */
  }
  return clean.toUpperCase().slice(0, 100);
}

export function deterministicMovieSeriesId(tmdbId: number): string {
  const bytes = createHash('sha256')
    .update(`evenity:tmdb:movie:${tmdbId}`)
    .digest();
  // Format first 16 bytes as RFC 4122 UUID v5
  bytes[6] = (bytes[6]! & 0x0f) | 0x50;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bytes.subarray(0, 16).toString('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32),
  ].join('-');
}

function cleanText(value: string | null | undefined): string {
  return (value ?? '').replace(/\0/g, '').replace(/\s+/g, ' ').trim();
}

function truncateClean(value: string, maxLength: number): string {
  if (value.length <= maxLength) return value;
  const sliced = value.slice(0, maxLength - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  const base =
    lastSpace >= Math.floor(maxLength * 0.6)
      ? sliced.slice(0, lastSpace)
      : sliced;
  return `${base.replace(/[,;:\s-]+$/, '')}…`;
}

function parseIsoDatePrefix(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const match = raw.trim().match(/^(\d{4}-\d{2}-\d{2})/);
  if (!match) return null;
  const candidate = match[1]!;
  const parsed = Date.parse(`${candidate}T00:00:00.000Z`);
  return Number.isNaN(parsed) ? null : candidate;
}

function selectIndianReleaseInfo(details: TmdbMovieDetails): {
  indianReleaseDate: string | null;
  certification: string | null;
} {
  const entries = details.release_dates?.results ?? [];
  const inEntry = entries.find(
    (entry) => entry.iso_3166_1.toUpperCase() === 'IN',
  );
  const usEntry = entries.find(
    (entry) => entry.iso_3166_1.toUpperCase() === 'US',
  );

  // Prefer Theatrical (3), Limited Theatrical (2), Premiere (1), Digital (4)
  const typePriority = new Map([
    [3, 0],
    [2, 1],
    [1, 2],
    [4, 3],
    [5, 4],
    [6, 5],
  ]);

  let indianReleaseDate: string | null = null;
  let certification: string | null = null;

  if (inEntry && inEntry.release_dates.length > 0) {
    const sorted = [...inEntry.release_dates].sort((a, b) => {
      const pa = typePriority.get(a.type ?? 99) ?? 99;
      const pb = typePriority.get(b.type ?? 99) ?? 99;
      if (pa !== pb) return pa - pb;
      return (a.release_date ?? '').localeCompare(b.release_date ?? '');
    });
    for (const item of sorted) {
      if (!indianReleaseDate) {
        indianReleaseDate = parseIsoDatePrefix(item.release_date);
      }
      if (!certification) {
        const cert = cleanText(item.certification);
        if (cert) certification = cert.slice(0, 40);
      }
    }
  }

  if (!certification && usEntry) {
    for (const item of usEntry.release_dates) {
      const cert = cleanText(item.certification);
      if (cert) {
        certification = cert.slice(0, 40);
        break;
      }
    }
  }

  return { indianReleaseDate, certification };
}

function extractDirectorAndCast(details: TmdbMovieDetails): {
  director: string | null;
  mainCast: string[];
  performer: string | null;
} {
  const crew = details.credits?.crew ?? [];
  const directorRaw = crew.find(
    (member) => member.job?.toLowerCase() === 'director',
  )?.name;
  const director = cleanText(directorRaw) || null;

  const castSorted = [...(details.credits?.cast ?? [])].sort(
    (a, b) => (a.order ?? 999) - (b.order ?? 999),
  );
  const mainCast: string[] = [];
  const seen = new Set<string>();
  for (const member of castSorted) {
    const name = cleanText(member.name);
    if (name && !seen.has(name.toLowerCase())) {
      seen.add(name.toLowerCase());
      mainCast.push(name);
    }
    if (mainCast.length >= 4) break;
  }

  const parts: string[] = [];
  if (director) parts.push(director);
  for (const actor of mainCast) {
    if (!parts.includes(actor)) parts.push(actor);
  }
  if (parts.length === 0) {
    return { director, mainCast, performer: null };
  }

  // Fit as many complete names as possible within the 100-char performer column
  let performer = parts[0]!;
  if (performer.length > 100) {
    performer = truncateClean(performer, 100);
  } else {
    for (let i = 1; i < parts.length; i += 1) {
      const sep = i === 1 && director ? ' · ' : ', ';
      const next = `${performer}${sep}${parts[i]!}`;
      if (next.length > 100) break;
      performer = next;
    }
  }

  return { director, mainCast, performer };
}

function extractTrailerUrl(details: TmdbMovieDetails): string | null {
  const videos = details.videos?.results ?? [];
  const candidates = videos.filter(
    (v) =>
      v.site?.toLowerCase() === 'youtube' &&
      v.type?.toLowerCase() === 'trailer' &&
      typeof v.key === 'string' &&
      /^[A-Za-z0-9_-]{6,32}$/.test(v.key),
  );
  if (candidates.length === 0) return null;
  const chosen = candidates.find((v) => v.official === true) ?? candidates[0]!;
  return `https://www.youtube.com/watch?v=${chosen.key}`;
}

export function normalizeTmdbMovie(
  details: TmdbMovieDetails,
  imageSelection: TmdbImageSelection,
  now: Date = new Date(),
): NormalizedTmdbMovie | null {
  if (details.adult) return null;
  const title = cleanText(details.title);
  if (!title) return null;

  const originalTitle = cleanText(details.original_title) || null;
  const overview = cleanText(details.overview);
  const tagline = cleanText(details.tagline) || null;
  const originalLanguageCode =
    cleanText(details.original_language).toLowerCase() || 'en';
  const language = mapOriginalLanguage(originalLanguageCode);

  const spokenLanguages = [
    ...new Set(
      (details.spoken_languages ?? [])
        .map(
          (lang) =>
            cleanText(lang.english_name) ||
            mapOriginalLanguage(lang.iso_639_1 ?? ''),
        )
        .filter(Boolean),
    ),
  ];

  const releaseDate = parseIsoDatePrefix(details.release_date);
  const { indianReleaseDate, certification } = selectIndianReleaseInfo(details);

  const rawRuntime = details.runtime;
  const runtimeMinutes =
    typeof rawRuntime === 'number' && rawRuntime >= 15 && rawRuntime <= 1440
      ? rawRuntime
      : null;

  const genres = [
    ...new Set(
      (details.genres ?? []).map((g) => cleanText(g.name)).filter(Boolean),
    ),
  ];
  const primaryGenre = (genres[0] ?? 'Cinema').slice(0, 100);

  const productionCountries = [
    ...new Set(
      (details.production_countries ?? [])
        .map((c) => cleanText(c.name) || cleanText(c.iso_3166_1))
        .filter(Boolean),
    ),
  ];
  const productionCompanies = [
    ...new Set(
      (details.production_companies ?? [])
        .map((c) => cleanText(c.name))
        .filter(Boolean),
    ),
  ];

  const { director, mainCast, performer } = extractDirectorAndCast(details);
  const trailerUrl = extractTrailerUrl(details);

  const posterPath =
    details.poster_path ?? details.images?.posters[0]?.file_path ?? null;
  const backdropPath =
    details.backdrop_path ?? details.images?.backdrops[0]?.file_path ?? null;
  const { posterUrl, bannerUrl } = buildTmdbImageUrls(
    { posterPath, backdropPath },
    imageSelection,
  );

  return {
    tmdbId: details.id,
    seriesId: deterministicMovieSeriesId(details.id),
    title,
    originalTitle,
    overview,
    tagline,
    originalLanguageCode,
    language,
    spokenLanguages,
    releaseDate,
    indianReleaseDate,
    runtimeMinutes,
    genres,
    primaryGenre,
    productionCountries,
    productionCompanies,
    director,
    mainCast,
    performer,
    trailerUrl,
    posterUrl,
    bannerUrl,
    certification,
    tmdbVoteAverage:
      typeof details.vote_average === 'number' ? details.vote_average : null,
    tmdbVoteCount:
      typeof details.vote_count === 'number' ? details.vote_count : null,
    tmdbPopularity:
      typeof details.popularity === 'number' ? details.popularity : null,
    externalSource: 'TMDB',
    lastSyncedAt: now.toISOString(),
  };
}

export interface CinemaEventMetadata {
  name: string;
  category: 'cinema';
  seriesId: string;
  language: string;
  genre: string;
  performer: string | null;
  synopsis: string;
  durationMinutes?: number | undefined;
  posterUrl: string | null;
  bannerUrl: string | null;
  trailerUrl: string | null;
  ageGuidance: string | null;
  organizer: string;
  cancellationPolicy: string;
}

const DEMO_SYNOPSIS_NOTICE =
  'Simulated Evenity screening · Movie metadata via TMDB.';
const DEMO_CANCELLATION_POLICY =
  'Simulated demonstration listing — not a real commercial cinema ticket. Eligible cancellations restore demo seats strictly before start time.';

export function toCinemaEventMetadata(
  movie: NormalizedTmdbMovie,
): CinemaEventMetadata {
  const baseParts: string[] = [];
  if (movie.tagline && !movie.overview.includes(movie.tagline)) {
    baseParts.push(movie.tagline);
  }
  if (movie.overview) {
    baseParts.push(movie.overview);
  }
  const coreText = baseParts.join(' — ');
  const suffix = coreText ? ` ${DEMO_SYNOPSIS_NOTICE}` : DEMO_SYNOPSIS_NOTICE;
  const maxBodyLen = 1200 - suffix.length;
  const body = coreText ? truncateClean(coreText, maxBodyLen) : '';
  const synopsis = `${body}${suffix}`.slice(0, 1200);

  const studio = movie.productionCompanies[0];
  const organizer = studio
    ? truncateClean(`Simulated Screening · ${studio} (TMDB)`, 120)
    : 'Simulated Screening · TMDB Metadata';

  return {
    name: truncateClean(movie.title, 200),
    category: 'cinema',
    seriesId: movie.seriesId,
    language: movie.language.slice(0, 100),
    genre: movie.primaryGenre.slice(0, 100),
    performer: movie.performer,
    synopsis,
    ...(movie.runtimeMinutes !== null &&
    movie.runtimeMinutes >= 15 &&
    movie.runtimeMinutes <= 1440
      ? { durationMinutes: movie.runtimeMinutes }
      : {}),
    posterUrl: movie.posterUrl,
    bannerUrl: movie.bannerUrl,
    trailerUrl: movie.trailerUrl,
    ageGuidance: movie.certification,
    organizer,
    cancellationPolicy: DEMO_CANCELLATION_POLICY,
  };
}

export interface CollectTmdbMoviesOptions {
  targetCount: number;
  region?: string | undefined;
  languages?: readonly string[] | undefined;
  maxPagesPerSource?: number | undefined;
  now?: Date | undefined;
}

export interface CollectTmdbMoviesResult {
  movies: NormalizedTmdbMovie[];
  imageSelection: TmdbImageSelection;
  genreCount: number;
  discoveredUniqueCount: number;
  skippedCount: number;
  sourceCounts: Record<string, number>;
}

function qualityScore(summary: TmdbMovieSummary): number {
  let score = 0;
  if (summary.title.trim()) score += 10;
  if ((summary.overview ?? '').trim().length >= 20) score += 10;
  if (summary.poster_path) score += 20;
  if (summary.backdrop_path) score += 20;
  if (parseIsoDatePrefix(summary.release_date)) score += 5;
  score += Math.min(20, (summary.vote_count ?? 0) / 50);
  return score;
}

export async function collectBalancedTmdbMovies(
  client: TmdbClient,
  options: CollectTmdbMoviesOptions,
): Promise<CollectTmdbMoviesResult> {
  const targetCount = Math.max(1, options.targetCount);
  const region = options.region ?? 'IN';
  const languages = options.languages ?? DEFAULT_TMDB_LANGUAGES;
  const maxPages = Math.max(1, options.maxPagesPerSource ?? 3);
  const now = options.now ?? new Date();

  const [config, genres] = await Promise.all([
    client.getConfiguration(),
    client.getMovieGenres(),
  ]);
  const imageSelection = selectImageSizes(config);

  const byId = new Map<number, { summary: TmdbMovieSummary; bucket: string }>();
  const buckets = new Map<string, TmdbMovieSummary[]>();
  const sourceCounts: Record<string, number> = {};

  function record(bucket: string, results: readonly TmdbMovieSummary[]) {
    sourceCounts[bucket] = (sourceCounts[bucket] ?? 0) + results.length;
    const list = buckets.get(bucket) ?? [];
    for (const movie of results) {
      if (movie.adult || !movie.title.trim()) continue;
      if (!byId.has(movie.id)) {
        byId.set(movie.id, { summary: movie, bucket });
      } else {
        const existing = byId.get(movie.id)!;
        if (qualityScore(movie) > qualityScore(existing.summary)) {
          existing.summary = movie;
        }
      }
      if (!list.some((m) => m.id === movie.id)) {
        list.push(movie);
      }
      const langCode = (movie.original_language ?? '').trim().toLowerCase();
      if (langCode) {
        const langBucketKey = `lang:${langCode}`;
        const langList = buckets.get(langBucketKey) ?? [];
        if (!langList.some((m) => m.id === movie.id)) {
          langList.push(movie);
          buckets.set(langBucketKey, langList);
        }
      }
    }
    buckets.set(bucket, list);
  }

  for (let page = 1; page <= maxPages; page += 1) {
    const [nowPlaying, trending, popular, topRated, upcoming] =
      await Promise.all([
        client.getNowPlayingMovies({ region, page }),
        client.getTrendingMovies(page),
        client.getPopularMovies({ region, page }),
        client.getTopRatedMovies({ region, page }),
        client.getUpcomingMovies({ region, page }),
      ]);
    record('now_playing', nowPlaying.results);
    record('trending', trending.results);
    record('popular', popular.results);
    record('top_rated', topRated.results);
    record('upcoming', upcoming.results);
  }

  const discoverPages = Math.max(1, Math.min(maxPages, 3));
  for (const lang of languages) {
    for (let page = 1; page <= discoverPages; page += 1) {
      const discovered = await client.discoverMovies({
        originalLanguage: lang,
        region,
        page,
      });
      record(`lang:${lang}`, discovered.results);
      if (page >= discovered.total_pages) break;
    }
  }

  // Sort each bucket by artwork & metadata completeness first, then popularity
  for (const [key, list] of buckets.entries()) {
    list.sort((a, b) => {
      const qs = qualityScore(b) - qualityScore(a);
      if (qs !== 0) return qs;
      return (b.popularity ?? 0) - (a.popularity ?? 0);
    });
    buckets.set(key, list);
  }

  const bucketOrder = [
    ...languages.map((lang) => `lang:${lang}`),
    'now_playing',
    'trending',
    'popular',
    'top_rated',
    'upcoming',
  ];

  const selectedIds: number[] = [];
  const selectedSet = new Set<number>();
  const cursors = new Map<string, number>();

  // Over-fetch slightly (~10%) so 404s or sparse records don't starve targetCount
  const candidateLimit = Math.min(
    byId.size,
    Math.max(targetCount, Math.ceil(targetCount * 1.15)),
  );

  let progressed = true;
  while (selectedIds.length < candidateLimit && progressed) {
    progressed = false;
    for (const bucketKey of bucketOrder) {
      if (selectedIds.length >= candidateLimit) break;
      const list = buckets.get(bucketKey);
      if (!list) continue;
      let idx = cursors.get(bucketKey) ?? 0;
      while (idx < list.length && selectedSet.has(list[idx]!.id)) {
        idx += 1;
      }
      if (idx < list.length) {
        const chosen = list[idx]!;
        selectedIds.push(chosen.id);
        selectedSet.add(chosen.id);
        cursors.set(bucketKey, idx + 1);
        progressed = true;
      } else {
        cursors.set(bucketKey, idx);
      }
    }
  }

  const movies: NormalizedTmdbMovie[] = [];
  let skippedCount = 0;

  const detailResults = await Promise.all(
    selectedIds.map(async (id) => {
      try {
        return await client.getMovieDetails(id);
      } catch (err) {
        if (err instanceof TmdbNotFoundError) {
          return null;
        }
        throw err;
      }
    }),
  );

  for (const detail of detailResults) {
    if (!detail) {
      skippedCount += 1;
      continue;
    }
    const normalized = normalizeTmdbMovie(detail, imageSelection, now);
    if (!normalized) {
      skippedCount += 1;
      continue;
    }
    movies.push(normalized);
    if (movies.length >= targetCount) break;
  }

  return {
    movies,
    imageSelection,
    genreCount: genres.length,
    discoveredUniqueCount: byId.size,
    skippedCount,
    sourceCounts,
  };
}
