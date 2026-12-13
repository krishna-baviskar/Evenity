import type { TmdbConfiguration } from './types.ts';

export interface TmdbImageSelection {
  secureBaseUrl: string;
  posterSize: string;
  backdropSize: string;
}

const DEFAULT_SECURE_BASE_URL = 'https://image.tmdb.org/t/p/';
const POSTER_SIZE_PREFERENCE = ['w500', 'w342', 'w780', 'original'] as const;
const BACKDROP_SIZE_PREFERENCE = ['w1280', 'w780', 'original'] as const;

const SAFE_IMAGE_PATH_REGEX = /^\/?[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)$/i;

function pickPreferredSize(
  supported: readonly string[],
  preferences: readonly string[],
  fallback: string,
): string {
  for (const preferred of preferences) {
    if (supported.includes(preferred)) {
      return preferred;
    }
  }
  return supported[0] ?? fallback;
}

export function selectImageSizes(
  config: TmdbConfiguration,
): TmdbImageSelection {
  const parsed = URL.parse(config.images.secure_base_url);
  const secureBaseUrl =
    parsed && parsed.protocol === 'https:'
      ? parsed.toString().replace(/\/?$/, '/')
      : DEFAULT_SECURE_BASE_URL;

  return {
    secureBaseUrl,
    posterSize: pickPreferredSize(
      config.images.poster_sizes,
      POSTER_SIZE_PREFERENCE,
      'w500',
    ),
    backdropSize: pickPreferredSize(
      config.images.backdrop_sizes,
      BACKDROP_SIZE_PREFERENCE,
      'w1280',
    ),
  };
}

export function sanitizeTmdbImagePath(
  path: string | null | undefined,
): string | null {
  if (!path) return null;
  const trimmed = path.trim();
  if (!trimmed || !SAFE_IMAGE_PATH_REGEX.test(trimmed)) {
    return null;
  }
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

export function buildTmdbImageUrl(
  path: string | null | undefined,
  size: string,
  secureBaseUrl: string,
): string | null {
  const cleanPath = sanitizeTmdbImagePath(path);
  if (!cleanPath) return null;
  const base = secureBaseUrl.replace(/\/?$/, '/');
  const full = `${base}${encodeURIComponent(size)}${cleanPath}`;
  if (full.length > 500 || !full.startsWith('https://')) {
    return null;
  }
  return full;
}

export function buildTmdbImageUrls(
  paths: {
    posterPath?: string | null | undefined;
    backdropPath?: string | null | undefined;
  },
  selection: TmdbImageSelection,
): { posterUrl: string | null; bannerUrl: string | null } {
  return {
    posterUrl: buildTmdbImageUrl(
      paths.posterPath,
      selection.posterSize,
      selection.secureBaseUrl,
    ),
    bannerUrl: buildTmdbImageUrl(
      paths.backdropPath,
      selection.backdropSize,
      selection.secureBaseUrl,
    ),
  };
}
