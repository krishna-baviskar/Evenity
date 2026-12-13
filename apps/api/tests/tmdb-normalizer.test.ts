import { describe, expect, test } from 'vitest';
import { z } from 'zod';

import {
  collectBalancedTmdbMovies,
  deterministicMovieSeriesId,
  mapOriginalLanguage,
  normalizeTmdbMovie,
  toCinemaEventMetadata,
} from '../src/integrations/tmdb/normalizer.ts';
import type { TmdbClient } from '../src/integrations/tmdb/client.ts';
import type {
  TmdbMovieDetails,
  TmdbMovieSummary,
} from '../src/integrations/tmdb/types.ts';

const imageSelection = {
  secureBaseUrl: 'https://image.tmdb.org/t/p/',
  posterSize: 'w500',
  backdropSize: 'w1280',
};

function makeDetail(
  overrides: Partial<TmdbMovieDetails> = {},
): TmdbMovieDetails {
  return {
    id: 1001,
    title: 'Monsoon Horizon',
    original_title: 'Monsoon Horizon',
    original_language: 'hi',
    overview: 'A sound engineer records forgotten theatre halls across Mumbai.',
    tagline: 'Listen closely.',
    release_date: '2026-11-10',
    runtime: 138,
    adult: false,
    poster_path: '/poster1001.jpg',
    backdrop_path: '/backdrop1001.jpg',
    vote_average: 8.1,
    vote_count: 540,
    popularity: 85.2,
    genres: [
      { id: 18, name: 'Drama' },
      { id: 10402, name: 'Music' },
    ],
    spoken_languages: [
      { iso_639_1: 'hi', english_name: 'Hindi' },
      { iso_639_1: 'en', english_name: 'English' },
    ],
    production_countries: [{ iso_3166_1: 'IN', name: 'India' }],
    production_companies: [{ id: 10, name: 'Colaba Film Collective' }],
    credits: {
      cast: [
        { name: 'Meera Iyer', order: 0 },
        { name: 'Kabir Sen', order: 1 },
        { name: 'Rohan Joshi', order: 2 },
      ],
      crew: [{ name: 'Ananya Rao', job: 'Director' }],
    },
    videos: {
      results: [
        { site: 'YouTube', type: 'Teaser', key: 'teaser1234', official: true },
        {
          site: 'YouTube',
          type: 'Trailer',
          key: 'trailer5678',
          official: true,
        },
      ],
    },
    release_dates: {
      results: [
        {
          iso_3166_1: 'US',
          release_dates: [
            {
              certification: 'PG-13',
              release_date: '2026-11-01T00:00:00.000Z',
              type: 3,
            },
          ],
        },
        {
          iso_3166_1: 'IN',
          release_dates: [
            {
              certification: 'UA 13+',
              release_date: '2026-11-14T00:00:00.000Z',
              type: 3,
            },
          ],
        },
      ],
    },
    images: { backdrops: [], posters: [] },
    ...overrides,
  };
}

describe('TMDB metadata normalization and language mapping', () => {
  test('maps all eight configured Indian and international original languages cleanly', () => {
    expect(mapOriginalLanguage('hi')).toBe('Hindi');
    expect(mapOriginalLanguage('en')).toBe('English');
    expect(mapOriginalLanguage('mr')).toBe('Marathi');
    expect(mapOriginalLanguage('ta')).toBe('Tamil');
    expect(mapOriginalLanguage('te')).toBe('Telugu');
    expect(mapOriginalLanguage('ml')).toBe('Malayalam');
    expect(mapOriginalLanguage('kn')).toBe('Kannada');
    expect(mapOriginalLanguage('bn')).toBe('Bengali');
  });

  test('normalizes complete TMDB movie details including IN release date, certification, director, cast, official trailer, and valid UUID v5 seriesId', () => {
    const now = new Date('2026-12-13T10:00:00.000Z');
    const normalized = normalizeTmdbMovie(makeDetail(), imageSelection, now);
    expect(normalized).not.toBeNull();
    expect(z.uuid().safeParse(normalized!.seriesId).success).toBe(true);
    expect(normalized!.seriesId).toBe(deterministicMovieSeriesId(1001));
    expect(normalized).toMatchObject({
      tmdbId: 1001,
      title: 'Monsoon Horizon',
      language: 'Hindi',
      primaryGenre: 'Drama',
      indianReleaseDate: '2026-11-14',
      certification: 'UA 13+',
      runtimeMinutes: 138,
      director: 'Ananya Rao',
      trailerUrl: 'https://www.youtube.com/watch?v=trailer5678',
      posterUrl: 'https://image.tmdb.org/t/p/w500/poster1001.jpg',
      bannerUrl: 'https://image.tmdb.org/t/p/w1280/backdrop1001.jpg',
      externalSource: 'TMDB',
      lastSyncedAt: '2026-12-13T10:00:00.000Z',
    });

    const eventMeta = toCinemaEventMetadata(normalized!);
    expect(eventMeta.category).toBe('cinema');
    expect(eventMeta.performer!.length).toBeLessThanOrEqual(100);
    expect(eventMeta.synopsis.length).toBeLessThanOrEqual(1200);
    expect(eventMeta.synopsis).toContain('Simulated Evenity screening');
    expect(eventMeta.synopsis).toContain('TMDB');
    expect(eventMeta.organizer.length).toBeLessThanOrEqual(120);
    expect(eventMeta.cancellationPolicy.length).toBeLessThanOrEqual(400);
  });

  test('skips adult titles or missing titles and falls back safely when runtime, overview, or artwork are absent', () => {
    const now = new Date('2026-12-13T10:00:00.000Z');
    expect(
      normalizeTmdbMovie(makeDetail({ adult: true }), imageSelection, now),
    ).toBeNull();
    expect(
      normalizeTmdbMovie(makeDetail({ title: '   ' }), imageSelection, now),
    ).toBeNull();

    const sparse = normalizeTmdbMovie(
      makeDetail({
        id: 2002,
        overview: null,
        tagline: null,
        runtime: null,
        poster_path: null,
        backdrop_path: null,
        videos: { results: [] },
        credits: { cast: [], crew: [] },
        release_dates: { results: [] },
        genres: [],
      }),
      imageSelection,
      now,
    );
    expect(sparse).not.toBeNull();
    expect(sparse!.runtimeMinutes).toBeNull();
    expect(sparse!.posterUrl).toBeNull();
    expect(sparse!.bannerUrl).toBeNull();
    expect(sparse!.trailerUrl).toBeNull();
    expect(sparse!.primaryGenre).toBe('Cinema');
    expect(sparse!.certification).toBeNull();

    const eventMeta = toCinemaEventMetadata(sparse!);
    expect(eventMeta.durationMinutes).toBeUndefined();
    expect(eventMeta.posterUrl).toBeNull();
    expect(eventMeta.bannerUrl).toBeNull();
  });
});

describe('Balanced TMDB discovery and deduplication', () => {
  test('deduplicates repeated TMDB movie IDs across collections and languages while balancing requested target count', async () => {
    const makeSummary = (
      id: number,
      lang: string,
      overrides: Partial<TmdbMovieSummary> = {},
    ): TmdbMovieSummary => ({
      id,
      title: `Film ${id}`,
      original_title: `Film ${id}`,
      original_language: lang,
      overview: `Overview for film ${id}`,
      release_date: '2026-10-15',
      genre_ids: [18],
      poster_path: `/p${id}.jpg`,
      backdrop_path: `/b${id}.jpg`,
      adult: false,
      vote_average: 7.5,
      vote_count: 100,
      popularity: 50,
      ...overrides,
    });

    const pageOf = (results: TmdbMovieSummary[]) => ({
      page: 1,
      total_pages: 1,
      total_results: results.length,
      results,
    });

    const client: TmdbClient = {
      getConfiguration: async () => ({
        images: {
          secure_base_url: 'https://image.tmdb.org/t/p/',
          poster_sizes: ['w500'],
          backdrop_sizes: ['w1280'],
        },
      }),
      getMovieGenres: async () => [{ id: 18, name: 'Drama' }],
      getNowPlayingMovies: async () =>
        pageOf([makeSummary(1, 'hi'), makeSummary(2, 'en')]),
      getUpcomingMovies: async () =>
        pageOf([makeSummary(2, 'en'), makeSummary(3, 'ta')]),
      getPopularMovies: async () =>
        pageOf([makeSummary(1, 'hi'), makeSummary(4, 'te')]),
      getTopRatedMovies: async () => pageOf([makeSummary(5, 'ml')]),
      getTrendingMovies: async () =>
        pageOf([makeSummary(1, 'hi'), makeSummary(6, 'mr')]),
      discoverMovies: async (params) => {
        const originalLanguage = params?.originalLanguage;
        if (originalLanguage === 'kn') return pageOf([makeSummary(7, 'kn')]);
        if (originalLanguage === 'bn') return pageOf([makeSummary(8, 'bn')]);
        if (originalLanguage === 'hi')
          return pageOf([makeSummary(1, 'hi'), makeSummary(9, 'hi')]);
        return pageOf([]);
      },
      getMovieDetails: async (id) =>
        makeDetail({
          id,
          title: `Film ${id}`,
          original_language:
            id === 2
              ? 'en'
              : id === 3
                ? 'ta'
                : id === 4
                  ? 'te'
                  : id === 5
                    ? 'ml'
                    : id === 6
                      ? 'mr'
                      : id === 7
                        ? 'kn'
                        : id === 8
                          ? 'bn'
                          : 'hi',
          poster_path: `/p${id}.jpg`,
          backdrop_path: `/b${id}.jpg`,
        }),
    };

    const result = await collectBalancedTmdbMovies(client, {
      targetCount: 8,
      languages: ['hi', 'en', 'mr', 'ta', 'te', 'ml', 'kn', 'bn'],
      region: 'IN',
      maxPagesPerSource: 1,
      now: new Date('2026-12-13T10:00:00.000Z'),
    });

    expect(result.movies).toHaveLength(8);
    expect(new Set(result.movies.map((m) => m.tmdbId)).size).toBe(8);
    expect(new Set(result.movies.map((m) => m.originalLanguageCode))).toEqual(
      new Set(['hi', 'en', 'mr', 'ta', 'te', 'ml', 'kn', 'bn']),
    );
  });
});
