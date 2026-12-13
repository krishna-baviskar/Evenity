import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';

import {
  tmdbConfigurationSchema,
  tmdbGenreListSchema,
  tmdbMovieDetailsSchema,
  tmdbMovieListResponseSchema,
  type TmdbConfiguration,
  type TmdbGenre,
  type TmdbMovieDetails,
  type TmdbMovieListResponse,
} from './types.ts';

export class TmdbConfigError extends Error {}
export class TmdbAuthError extends Error {}
export class TmdbNotFoundError extends Error {}
export class TmdbRateLimitError extends Error {}
export class TmdbValidationError extends Error {}
export class TmdbNetworkError extends Error {}

export type TmdbAuthMode = 'bearer' | 'api_key';

export interface ResolvedTmdbConfig {
  token: string;
  authMode: TmdbAuthMode;
  sourceKey: 'TMDB_API_TOKEN' | 'TMDB_ACCESS_TOKEN';
}

const HEX_32_KEY_PATTERN = /^[a-f0-9]{32}$/i;

export function resolveTmdbConfig(
  env: Readonly<Record<string, string | undefined>>,
): ResolvedTmdbConfig {
  const apiToken = env.TMDB_API_TOKEN?.trim();
  if (apiToken) {
    return {
      token: apiToken,
      authMode: HEX_32_KEY_PATTERN.test(apiToken) ? 'api_key' : 'bearer',
      sourceKey: 'TMDB_API_TOKEN',
    };
  }

  const accessToken = env.TMDB_ACCESS_TOKEN?.trim();
  if (accessToken) {
    return {
      token: accessToken,
      authMode: HEX_32_KEY_PATTERN.test(accessToken) ? 'api_key' : 'bearer',
      sourceKey: 'TMDB_ACCESS_TOKEN',
    };
  }

  throw new TmdbConfigError(
    'TMDB_API_TOKEN is required to import external movie metadata.',
  );
}

export interface TmdbDiscoveryParams {
  page?: number | undefined;
  region?: string | undefined;
  language?: string | undefined;
}

export interface TmdbDiscoverMovieParams {
  page?: number | undefined;
  region?: string | undefined;
  originalLanguage?: string | undefined;
  sortBy?: string | undefined;
  minVoteCount?: number | undefined;
  releaseDateLte?: string | undefined;
  releaseDateGte?: string | undefined;
}

export interface TmdbClientOptions {
  token: string;
  authMode?: TmdbAuthMode | undefined;
  baseUrl?: string | undefined;
  timeoutMs?: number | undefined;
  maxConcurrency?: number | undefined;
  maxRetries?: number | undefined;
  fetchImpl?: typeof fetch | undefined;
  sleep?: ((ms: number) => Promise<void>) | undefined;
}

function createSemaphore(limit: number) {
  let active = 0;
  const waiters: Array<() => void> = [];

  return async function withSlot<T>(task: () => Promise<T>): Promise<T> {
    if (active >= limit) {
      await new Promise<void>((resolve) => {
        waiters.push(resolve);
      });
    }
    active += 1;
    try {
      return await task();
    } finally {
      active -= 1;
      const next = waiters.shift();
      if (next) next();
    }
  };
}

function parseRetryAfterMs(headerValue: string | null): number | null {
  if (!headerValue) return null;
  const trimmed = headerValue.trim();
  if (/^\d+$/.test(trimmed)) {
    return Math.min(30_000, Math.max(0, Number(trimmed) * 1000));
  }
  const timestamp = Date.parse(trimmed);
  if (!Number.isNaN(timestamp)) {
    return Math.min(30_000, Math.max(0, timestamp - Date.now()));
  }
  return null;
}

function sanitizePathForError(path: string): string {
  return path.replace(/([?&]api_key=)[^&]+/gi, '$1[REDACTED]');
}

export interface TmdbClient {
  getConfiguration(): Promise<TmdbConfiguration>;
  getMovieGenres(language?: string): Promise<TmdbGenre[]>;
  getNowPlayingMovies(
    params?: TmdbDiscoveryParams,
  ): Promise<TmdbMovieListResponse>;
  getUpcomingMovies(
    params?: TmdbDiscoveryParams,
  ): Promise<TmdbMovieListResponse>;
  getPopularMovies(
    params?: TmdbDiscoveryParams,
  ): Promise<TmdbMovieListResponse>;
  getTopRatedMovies(
    params?: TmdbDiscoveryParams,
  ): Promise<TmdbMovieListResponse>;
  getTrendingMovies(page?: number): Promise<TmdbMovieListResponse>;
  discoverMovies(
    params?: TmdbDiscoverMovieParams,
  ): Promise<TmdbMovieListResponse>;
  getMovieDetails(movieId: number): Promise<TmdbMovieDetails>;
}

export function createTmdbClient(options: TmdbClientOptions): TmdbClient {
  const token = options.token.trim();
  if (!token) {
    throw new TmdbConfigError('TMDB authentication token must not be blank.');
  }

  const authMode: TmdbAuthMode = options.authMode ?? 'bearer';
  const baseUrl = (options.baseUrl ?? 'https://api.themoviedb.org/3').replace(
    /\/+$/,
    '',
  );
  const timeoutMs = options.timeoutMs ?? 10_000;
  const maxConcurrency = Math.max(1, Math.min(8, options.maxConcurrency ?? 4));
  const maxRetries = Math.max(0, Math.min(5, options.maxRetries ?? 3));
  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep = options.sleep ?? ((ms: number) => delay(ms));
  const withSlot = createSemaphore(maxConcurrency);

  async function requestJson<TSchema extends z.ZodType>(
    path: string,
    query: Record<string, string | number | boolean | undefined>,
    schema: TSchema,
  ): Promise<z.output<TSchema>> {
    const url = new URL(`${baseUrl}${path}`);
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== '') {
        url.searchParams.set(key, String(value));
      }
    }
    if (authMode === 'api_key') {
      url.searchParams.set('api_key', token);
    }

    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
    if (authMode === 'bearer') {
      headers.Authorization = `Bearer ${token}`;
    }

    const safeEndpoint = sanitizePathForError(url.pathname);

    return withSlot(async () => {
      for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
        let response: Response;
        try {
          response = await fetchImpl(url.toString(), {
            method: 'GET',
            headers,
            signal: AbortSignal.timeout(timeoutMs),
          });
        } catch (err) {
          if (attempt < maxRetries) {
            await sleep(Math.min(10_000, 300 * 2 ** attempt));
            continue;
          }
          const name = err instanceof Error ? err.name : 'NetworkError';
          throw new TmdbNetworkError(
            `TMDB request failed (${name}) at ${safeEndpoint}.`,
          );
        }

        if (response.status === 401 || response.status === 403) {
          throw new TmdbAuthError(
            `TMDB authentication rejected with HTTP ${response.status} at ${safeEndpoint}.`,
          );
        }
        if (response.status === 404) {
          throw new TmdbNotFoundError(
            `TMDB resource not found at ${safeEndpoint}.`,
          );
        }
        if (response.status === 429) {
          if (attempt < maxRetries) {
            const retryAfterMs =
              parseRetryAfterMs(response.headers.get('Retry-After')) ??
              Math.min(15_000, 500 * 2 ** attempt);
            await sleep(retryAfterMs);
            continue;
          }
          throw new TmdbRateLimitError(
            `TMDB rate limit exceeded at ${safeEndpoint}.`,
          );
        }
        if (response.status >= 500) {
          if (attempt < maxRetries) {
            await sleep(Math.min(10_000, 400 * 2 ** attempt));
            continue;
          }
          throw new TmdbNetworkError(
            `TMDB server error HTTP ${response.status} at ${safeEndpoint}.`,
          );
        }
        if (!response.ok) {
          throw new TmdbNetworkError(
            `TMDB unexpected HTTP ${response.status} at ${safeEndpoint}.`,
          );
        }

        let raw: unknown;
        try {
          raw = await response.json();
        } catch {
          throw new TmdbValidationError(
            `TMDB returned invalid JSON from ${safeEndpoint}.`,
          );
        }

        const parsed = schema.safeParse(raw);
        if (!parsed.success) {
          throw new TmdbValidationError(
            `TMDB response failed schema validation at ${safeEndpoint}.`,
          );
        }
        return parsed.data;
      }

      throw new TmdbNetworkError(
        `TMDB request exhausted retries at ${safeEndpoint}.`,
      );
    });
  }

  return {
    getConfiguration() {
      return requestJson('/configuration', {}, tmdbConfigurationSchema);
    },
    async getMovieGenres(language = 'en-US') {
      const res = await requestJson(
        '/genre/movie/list',
        { language },
        tmdbGenreListSchema,
      );
      return res.genres;
    },
    getNowPlayingMovies(params = {}) {
      return requestJson(
        '/movie/now_playing',
        {
          page: params.page ?? 1,
          region: params.region ?? 'IN',
          language: params.language ?? 'en-US',
        },
        tmdbMovieListResponseSchema,
      );
    },
    getUpcomingMovies(params = {}) {
      return requestJson(
        '/movie/upcoming',
        {
          page: params.page ?? 1,
          region: params.region ?? 'IN',
          language: params.language ?? 'en-US',
        },
        tmdbMovieListResponseSchema,
      );
    },
    getPopularMovies(params = {}) {
      return requestJson(
        '/movie/popular',
        {
          page: params.page ?? 1,
          region: params.region ?? 'IN',
          language: params.language ?? 'en-US',
        },
        tmdbMovieListResponseSchema,
      );
    },
    getTopRatedMovies(params = {}) {
      return requestJson(
        '/movie/top_rated',
        {
          page: params.page ?? 1,
          region: params.region ?? 'IN',
          language: params.language ?? 'en-US',
        },
        tmdbMovieListResponseSchema,
      );
    },
    getTrendingMovies(page = 1) {
      return requestJson(
        '/trending/movie/week',
        { page },
        tmdbMovieListResponseSchema,
      );
    },
    discoverMovies(params = {}) {
      return requestJson(
        '/discover/movie',
        {
          page: params.page ?? 1,
          region: params.region ?? 'IN',
          with_original_language: params.originalLanguage,
          sort_by: params.sortBy ?? 'popularity.desc',
          include_adult: false,
          include_video: false,
          'vote_count.gte': params.minVoteCount,
          'primary_release_date.gte': params.releaseDateGte,
          'primary_release_date.lte': params.releaseDateLte,
        },
        tmdbMovieListResponseSchema,
      );
    },
    getMovieDetails(movieId: number) {
      return requestJson(
        `/movie/${movieId}`,
        {
          append_to_response: 'credits,videos,release_dates,images',
        },
        tmdbMovieDetailsSchema,
      );
    },
  };
}
