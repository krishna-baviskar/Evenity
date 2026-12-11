import {
  CINEMA_VENUE_CONFIG,
  type VenueConfig,
  type VenueType,
} from './venue-engine.ts';

const TEMPLATES_REGISTRY: Partial<Record<VenueType, VenueConfig>> = {
  cinema: CINEMA_VENUE_CONFIG,
};

export function registerVenueTemplates(
  templates: Partial<Record<VenueType, VenueConfig>>,
) {
  Object.assign(TEMPLATES_REGISTRY, templates);
}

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
  const base = TEMPLATES_REGISTRY[venueType] ?? CINEMA_VENUE_CONFIG;
  if (!venueDisplayName) return base;
  return {
    ...base,
    name: venueDisplayName,
  };
}

export function resolveVenueConfigForEvent(event: {
  category: string;
  venue: string;
}): VenueConfig {
  const venueType = inferVenueTypeFromCategory(event.category, event.venue);
  return resolveVenueTemplate(venueType, event.venue);
}
