import {
  CINEMA_VENUE_CONFIG,
  validateVenueConfig,
  type VenueConfig,
  type VenueType,
} from './venue-engine.ts';
import { ALL_VENUE_TEMPLATES } from './venue-templates.ts';

export function inferVenueTypeFromCategory(
  category: string,
  venueName = '',
): VenueType {
  const normalized = `${category} ${venueName}`.toLowerCase();
  if (
    normalized.includes('cinema') ||
    normalized.includes('film') ||
    normalized.includes('movie') ||
    normalized.includes('imax') ||
    normalized.includes('screening')
  ) {
    return 'cinema';
  }
  if (normalized.includes('festival') || normalized.includes('open-air')) {
    return 'festival';
  }
  if (
    normalized.includes('sport') ||
    normalized.includes('stadium') ||
    normalized.includes('cup') ||
    normalized.includes('match')
  ) {
    return 'sports';
  }
  if (
    normalized.includes('theatre') ||
    normalized.includes('theater') ||
    normalized.includes('drama') ||
    normalized.includes('opera') ||
    normalized.includes('play')
  ) {
    return 'theatre';
  }
  if (
    normalized.includes('conference') ||
    normalized.includes('summit') ||
    normalized.includes('keynote') ||
    normalized.includes('expo')
  ) {
    return 'conference';
  }
  if (
    normalized.includes('concert') ||
    normalized.includes('music') ||
    normalized.includes('live') ||
    normalized.includes('arena')
  ) {
    return 'concert';
  }
  return 'cinema';
}

export function resolveVenueTemplate(
  venueType: VenueType,
  venueDisplayName?: string,
): VenueConfig {
  const base = ALL_VENUE_TEMPLATES[venueType] ?? CINEMA_VENUE_CONFIG;
  if (!venueDisplayName) return base;
  return {
    ...base,
    name: venueDisplayName,
  };
}

export function resolveVenueConfigForEvent(event: {
  category: string;
  venue: string;
  venueConfig?: unknown;
}): VenueConfig {
  if (event.venueConfig) {
    const parsed = validateVenueConfig(event.venueConfig);
    if (parsed.success) {
      return parsed.data as VenueConfig;
    }
  }
  const venueType = inferVenueTypeFromCategory(event.category, event.venue);
  return resolveVenueTemplate(venueType, event.venue);
}
