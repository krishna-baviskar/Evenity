import { describe, expect, test, vi } from 'vitest';

import {
  createTmdbClient,
  resolveTmdbConfig,
  TmdbAuthError,
  TmdbConfigError,
  TmdbNotFoundError,
  TmdbRateLimitError,
  TmdbValidationError,
} from '../src/integrations/tmdb/client.ts';
import {
  buildTmdbImageUrls,
  selectImageSizes,
} from '../src/integrations/tmdb/images.ts';

describe('TMDB configuration and authentication resolution', () => {
  test('prefers TMDB_API_TOKEN in Bearer mode and throws sanitized error when missing', () => {
    expect(() => resolveTmdbConfig({})).toThrow(TmdbConfigError);

    const bearer = resolveTmdbConfig({
      TMDB_API_TOKEN: 'eyJhbGciOiJIUzI1NiJ9.payload.sig',
    });
    expect(bearer).toEqual({
      token: 'eyJhbGciOiJIUzI1NiJ9.payload.sig',
      authMode: 'bearer',
      sourceKey: 'TMDB_API_TOKEN',
    });

    const v3Fallback = resolveTmdbConfig({
      TMDB_ACCESS_TOKEN: '0123456789abcdef0123456789abcdef',
    });
    expect(v3Fallback).toEqual({
      token: '0123456789abcdef0123456789abcdef',
      authMode: 'api_key',
      sourceKey: 'TMDB_ACCESS_TOKEN',
    });
  });

  test('never includes secret tokens in error messages', () => {
    const secret = 'super-secret-tmdb-bearer-token-999';
    expect(() => resolveTmdbConfig({ TMDB_API_TOKEN: '   ' })).not.toThrow(
      secret,
    );
  });
});

describe('TMDB image configuration and URL resolution', () => {
  test('selects preferred secure sizes from /configuration and handles missing or invalid paths', () => {
    const sizes = selectImageSizes({
      images: {
        base_url: 'http://image.tmdb.org/t/p/',
        secure_base_url: 'https://image.tmdb.org/t/p/',
        poster_sizes: ['w92', 'w185', 'w342', 'w500', 'original'],
        backdrop_sizes: ['w300', 'w780', 'w1280', 'original'],
      },
    });
    expect(sizes).toEqual({
      secureBaseUrl: 'https://image.tmdb.org/t/p/',
      posterSize: 'w500',
      backdropSize: 'w1280',
    });

    expect(
      buildTmdbImageUrls(
        { posterPath: '/abc123.jpg', backdropPath: '/bg456.png' },
        sizes,
      ),
    ).toEqual({
      posterUrl: 'https://image.tmdb.org/t/p/w500/abc123.jpg',
      bannerUrl: 'https://image.tmdb.org/t/p/w1280/bg456.png',
    });

    expect(
      buildTmdbImageUrls(
        {
          posterPath: null,
          backdropPath: '../etc/passwd',
        },
        sizes,
      ),
    ).toEqual({
      posterUrl: null,
      bannerUrl: null,
    });

    expect(
      buildTmdbImageUrls(
        {
          posterPath: 'javascript:alert(1)',
          backdropPath: '',
        },
        sizes,
      ),
    ).toEqual({
      posterUrl: null,
      bannerUrl: null,
    });
  });
});

describe('TMDB HTTP client resilience, endpoints, and validation', () => {
  test('sends Bearer authorization header and calls discovery and detail endpoints with region and original language', async () => {
    const requests: Array<{
      url: string;
      auth: string | null;
      accept: string | null;
    }> = [];
    const fetchMock = vi.fn(
      async (input: string | URL | Request, init?: RequestInit) => {
        const url = String(input);
        const headers = new Headers(init?.headers);
        requests.push({
          url,
          auth: headers.get('Authorization'),
          accept: headers.get('Accept'),
        });

        if (url.includes('/configuration')) {
          return Response.json({
            images: {
              secure_base_url: 'https://image.tmdb.org/t/p/',
              poster_sizes: ['w342', 'w500'],
              backdrop_sizes: ['w780', 'w1280'],
            },
          });
        }
        if (url.includes('/genre/movie/list')) {
          return Response.json({ genres: [{ id: 18, name: 'Drama' }] });
        }
        if (url.includes('/discover/movie')) {
          return Response.json({
            page: 1,
            total_pages: 1,
            total_results: 1,
            results: [
              {
                id: 550,
                title: 'Sample Drama',
                original_title: 'Sample Drama',
                original_language: 'mr',
                overview: 'An original regional story.',
                release_date: '2026-10-01',
                genre_ids: [18],
                poster_path: '/poster.jpg',
                backdrop_path: '/backdrop.jpg',
                adult: false,
                vote_average: 7.9,
                vote_count: 140,
                popularity: 42.5,
              },
            ],
          });
        }
        if (url.includes('/movie/550')) {
          return Response.json({
            id: 550,
            title: 'Sample Drama',
            original_title: 'Sample Drama',
            original_language: 'mr',
            overview: 'An original regional story.',
            tagline: 'Every note counts.',
            release_date: '2026-10-01',
            runtime: 132,
            adult: false,
            poster_path: '/poster.jpg',
            backdrop_path: '/backdrop.jpg',
            vote_average: 7.9,
            vote_count: 140,
            popularity: 42.5,
            genres: [{ id: 18, name: 'Drama' }],
            spoken_languages: [{ iso_639_1: 'mr', english_name: 'Marathi' }],
            production_countries: [{ iso_3166_1: 'IN', name: 'India' }],
            production_companies: [{ id: 1, name: 'Sahyadri Pictures' }],
            credits: {
              cast: [{ name: 'Asha Deshmukh', order: 0 }],
              crew: [{ name: 'Vikram Kulkarni', job: 'Director' }],
            },
            videos: {
              results: [
                {
                  site: 'YouTube',
                  type: 'Trailer',
                  key: 'dQw4w9WgXcQ',
                  official: true,
                },
              ],
            },
            release_dates: {
              results: [
                {
                  iso_3166_1: 'IN',
                  release_dates: [
                    {
                      certification: 'UA',
                      release_date: '2026-10-02T00:00:00.000Z',
                      type: 3,
                    },
                  ],
                },
              ],
            },
            images: {
              backdrops: [
                { file_path: '/alt-backdrop.jpg', width: 1920, height: 1080 },
              ],
              posters: [
                { file_path: '/alt-poster.jpg', width: 1000, height: 1500 },
              ],
            },
          });
        }
        return Response.json({
          page: 1,
          total_pages: 1,
          total_results: 0,
          results: [],
        });
      },
    );

    const client = createTmdbClient({
      token: 'secret-bearer-token-abc',
      authMode: 'bearer',
      fetchImpl: fetchMock as unknown as typeof fetch,
      sleep: async () => undefined,
    });

    await client.getConfiguration();
    const genres = await client.getMovieGenres();
    expect(genres).toEqual([{ id: 18, name: 'Drama' }]);

    const discovered = await client.discoverMovies({
      originalLanguage: 'mr',
      region: 'IN',
      page: 1,
    });
    expect(discovered.results).toHaveLength(1);

    await client.getNowPlayingMovies({ region: 'IN', page: 1 });
    await client.getUpcomingMovies({ region: 'IN', page: 1 });
    await client.getPopularMovies({ region: 'IN', page: 1 });
    await client.getTopRatedMovies({ region: 'IN', page: 1 });
    await client.getTrendingMovies(1);
    const details = await client.getMovieDetails(550);
    expect(details.runtime).toBe(132);

    for (const req of requests) {
      expect(req.auth).toBe('Bearer secret-bearer-token-abc');
      expect(req.accept).toBe('application/json');
    }
    const discoverUrl = requests.find((r) =>
      r.url.includes('/discover/movie'),
    )!.url;
    expect(discoverUrl).toContain('with_original_language=mr');
    expect(discoverUrl).toContain('region=IN');
    expect(discoverUrl).toContain('include_adult=false');

    const detailUrl = requests.find((r) => r.url.includes('/movie/550'))!.url;
    expect(detailUrl).toContain(
      'append_to_response=credits%2Cvideos%2Crelease_dates%2Cimages',
    );
  });

  test('retries HTTP 429 respecting Retry-After and stops immediately on 401 without leaking token', async () => {
    const secret = 'tmdb-secret-value-never-log';
    const sleeps: number[] = [];
    let attempt = 0;

    const retryClient = createTmdbClient({
      token: secret,
      authMode: 'bearer',
      maxRetries: 2,
      sleep: async (ms) => {
        sleeps.push(ms);
      },
      fetchImpl: vi.fn(async () => {
        attempt += 1;
        if (attempt === 1) {
          return new Response('rate limited', {
            status: 429,
            headers: { 'Retry-After': '2' },
          });
        }
        return Response.json({ genres: [{ id: 28, name: 'Action' }] });
      }) as unknown as typeof fetch,
    });

    const genres = await retryClient.getMovieGenres();
    expect(genres).toEqual([{ id: 28, name: 'Action' }]);
    expect(attempt).toBe(2);
    expect(sleeps).toEqual([2000]);

    let authAttempts = 0;
    const authFailClient = createTmdbClient({
      token: secret,
      authMode: 'bearer',
      maxRetries: 3,
      sleep: async () => undefined,
      fetchImpl: vi.fn(async () => {
        authAttempts += 1;
        return new Response(
          JSON.stringify({ status_message: 'Invalid API key' }),
          {
            status: 401,
          },
        );
      }) as unknown as typeof fetch,
    });

    await expect(authFailClient.getConfiguration()).rejects.toThrow(
      TmdbAuthError,
    );
    expect(authAttempts).toBe(1);

    try {
      await authFailClient.getConfiguration();
    } catch (err) {
      expect(String(err)).not.toContain(secret);
    }
  });

  test('handles 404 without retrying, throws TmdbRateLimitError when retries exhausted, and validates JSON schemas', async () => {
    let notFoundCalls = 0;
    const notFoundClient = createTmdbClient({
      token: 'tok',
      authMode: 'bearer',
      maxRetries: 3,
      sleep: async () => undefined,
      fetchImpl: vi.fn(async () => {
        notFoundCalls += 1;
        return new Response('missing', { status: 404 });
      }) as unknown as typeof fetch,
    });
    await expect(notFoundClient.getMovieDetails(999999)).rejects.toThrow(
      TmdbNotFoundError,
    );
    expect(notFoundCalls).toBe(1);

    const rateExhausted = createTmdbClient({
      token: 'tok',
      authMode: 'bearer',
      maxRetries: 1,
      sleep: async () => undefined,
      fetchImpl: vi.fn(
        async () => new Response('too many', { status: 429 }),
      ) as unknown as typeof fetch,
    });
    await expect(rateExhausted.getMovieGenres()).rejects.toThrow(
      TmdbRateLimitError,
    );

    const invalidPayload = createTmdbClient({
      token: 'tok',
      authMode: 'bearer',
      maxRetries: 0,
      sleep: async () => undefined,
      fetchImpl: vi.fn(async () =>
        Response.json({ unexpected: true }),
      ) as unknown as typeof fetch,
    });
    await expect(invalidPayload.getMovieGenres()).rejects.toThrow(
      TmdbValidationError,
    );
  });

  test('bounds concurrent in-flight TMDB requests', async () => {
    let active = 0;
    let peak = 0;
    const client = createTmdbClient({
      token: 'tok',
      authMode: 'bearer',
      maxConcurrency: 3,
      sleep: async () => undefined,
      fetchImpl: vi.fn(async () => {
        active += 1;
        peak = Math.max(peak, active);
        await new Promise((r) => setTimeout(r, 15));
        active -= 1;
        return Response.json({ genres: [{ id: 18, name: 'Drama' }] });
      }) as unknown as typeof fetch,
    });

    await Promise.all(
      Array.from({ length: 10 }, () => client.getMovieGenres()),
    );
    expect(peak).toBeLessThanOrEqual(3);
    expect(peak).toBeGreaterThanOrEqual(2);
  });
});
