import { z } from 'zod';

export const tmdbConfigurationSchema = z.object({
  images: z.object({
    base_url: z.string().optional(),
    secure_base_url: z.string().url(),
    poster_sizes: z.array(z.string().min(1)).min(1),
    backdrop_sizes: z.array(z.string().min(1)).min(1),
  }),
});

export type TmdbConfiguration = z.output<typeof tmdbConfigurationSchema>;

export const tmdbGenreSchema = z.object({
  id: z.number().int(),
  name: z.string().min(1),
});

export const tmdbGenreListSchema = z.object({
  genres: z.array(tmdbGenreSchema),
});

export type TmdbGenre = z.output<typeof tmdbGenreSchema>;

export const tmdbMovieSummarySchema = z.object({
  id: z.number().int().positive(),
  title: z.string().default(''),
  original_title: z.string().nullish(),
  original_language: z.string().nullish(),
  overview: z.string().nullish(),
  release_date: z.string().nullish(),
  genre_ids: z.array(z.number().int()).optional().default([]),
  poster_path: z.string().nullish(),
  backdrop_path: z.string().nullish(),
  adult: z.boolean().optional().default(false),
  vote_average: z.number().nullish(),
  vote_count: z.number().int().nullish(),
  popularity: z.number().nullish(),
});

export type TmdbMovieSummary = z.output<typeof tmdbMovieSummarySchema>;

export const tmdbMovieListResponseSchema = z.object({
  page: z.number().int().min(1),
  total_pages: z.number().int().min(0),
  total_results: z.number().int().min(0),
  results: z.array(tmdbMovieSummarySchema),
});

export type TmdbMovieListResponse = z.output<
  typeof tmdbMovieListResponseSchema
>;

export const tmdbMovieDetailsSchema = z.object({
  id: z.number().int().positive(),
  title: z.string().default(''),
  original_title: z.string().nullish(),
  original_language: z.string().nullish(),
  overview: z.string().nullish(),
  tagline: z.string().nullish(),
  release_date: z.string().nullish(),
  runtime: z.number().int().nullish(),
  adult: z.boolean().optional().default(false),
  poster_path: z.string().nullish(),
  backdrop_path: z.string().nullish(),
  vote_average: z.number().nullish(),
  vote_count: z.number().int().nullish(),
  popularity: z.number().nullish(),
  genres: z.array(tmdbGenreSchema).optional().default([]),
  spoken_languages: z
    .array(
      z.object({
        iso_639_1: z.string().optional(),
        english_name: z.string().nullish(),
        name: z.string().nullish(),
      }),
    )
    .optional()
    .default([]),
  production_countries: z
    .array(
      z.object({
        iso_3166_1: z.string().optional(),
        name: z.string().nullish(),
      }),
    )
    .optional()
    .default([]),
  production_companies: z
    .array(
      z.object({
        id: z.number().int().optional(),
        name: z.string().nullish(),
      }),
    )
    .optional()
    .default([]),
  credits: z
    .object({
      cast: z
        .array(
          z.object({
            name: z.string(),
            order: z.number().int().optional(),
          }),
        )
        .optional()
        .default([]),
      crew: z
        .array(
          z.object({
            name: z.string(),
            job: z.string().nullish(),
          }),
        )
        .optional()
        .default([]),
    })
    .optional(),
  videos: z
    .object({
      results: z
        .array(
          z.object({
            site: z.string().nullish(),
            type: z.string().nullish(),
            key: z.string().nullish(),
            official: z.boolean().optional(),
          }),
        )
        .optional()
        .default([]),
    })
    .optional(),
  release_dates: z
    .object({
      results: z
        .array(
          z.object({
            iso_3166_1: z.string(),
            release_dates: z
              .array(
                z.object({
                  certification: z.string().nullish(),
                  release_date: z.string().nullish(),
                  type: z.number().int().optional(),
                }),
              )
              .optional()
              .default([]),
          }),
        )
        .optional()
        .default([]),
    })
    .optional(),
  images: z
    .object({
      backdrops: z
        .array(
          z.object({
            file_path: z.string(),
            width: z.number().int().optional(),
            height: z.number().int().optional(),
          }),
        )
        .optional()
        .default([]),
      posters: z
        .array(
          z.object({
            file_path: z.string(),
            width: z.number().int().optional(),
            height: z.number().int().optional(),
          }),
        )
        .optional()
        .default([]),
    })
    .optional(),
});

export type TmdbMovieDetails = z.output<typeof tmdbMovieDetailsSchema>;

export interface NormalizedTmdbMovie {
  tmdbId: number;
  seriesId: string;
  title: string;
  originalTitle: string | null;
  overview: string;
  tagline: string | null;
  originalLanguageCode: string;
  language: string;
  spokenLanguages: string[];
  releaseDate: string | null;
  indianReleaseDate: string | null;
  runtimeMinutes: number | null;
  genres: string[];
  primaryGenre: string;
  productionCountries: string[];
  productionCompanies: string[];
  director: string | null;
  mainCast: string[];
  performer: string | null;
  trailerUrl: string | null;
  posterUrl: string | null;
  bannerUrl: string | null;
  certification: string | null;
  tmdbVoteAverage: number | null;
  tmdbVoteCount: number | null;
  tmdbPopularity: number | null;
  externalSource: 'TMDB';
  lastSyncedAt: string;
}
