import {
  CINEMA_VENUE_CONFIG,
  validateVenueConfig,
  type SeatingClassId,
  type VenueConfig,
  type VenueType,
} from './venue-engine.ts';
import { ALL_VENUE_TEMPLATES } from './venue-templates.ts';

export function usesAuditorium(type: VenueType) {
  return ['cinema', 'theatre', 'concert', 'conference'].includes(type);
}

export function auditoriumTemplate(type: VenueType, name?: string) {
  if (type === 'concert' || type === 'conference') {
    return {
      ...CINEMA_VENUE_CONFIG,
      venueType: type,
      name:
        name ||
        (type === 'concert' ? 'Concert arena' : 'Conference auditorium'),
    };
  }
  return resolveVenueTemplate(type, name);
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
  const base = ALL_VENUE_TEMPLATES[venueType] ?? CINEMA_VENUE_CONFIG;
  if (!venueDisplayName) return base;
  return {
    ...base,
    name: venueDisplayName,
  };
}

function coerceSeatingClass(
  raw: string,
  allowed: ReadonlySet<SeatingClassId>,
  fallback: SeatingClassId,
): SeatingClassId {
  const lower = raw.toLowerCase() as SeatingClassId;
  return allowed.has(lower) ? lower : fallback;
}

export function resolveVenueConfigForEvent(event: {
  category: string;
  venue: string;
  venueConfig?: unknown;
  venueLayout?: Record<string, unknown> | null | undefined;
}): VenueConfig {
  if (event.venueConfig) {
    const parsed = validateVenueConfig(event.venueConfig);
    if (parsed.success) {
      return parsed.data as VenueConfig;
    }
  }

  if (event.venueLayout && typeof event.venueLayout === 'object') {
    if ('venueConfig' in event.venueLayout && event.venueLayout.venueConfig) {
      const parsed = validateVenueConfig(event.venueLayout.venueConfig);
      if (parsed.success) {
        return { ...(parsed.data as VenueConfig), name: event.venue };
      }
    }

    const rawType =
      typeof event.venueLayout.venueType === 'string'
        ? (event.venueLayout.venueType as VenueType)
        : inferVenueTypeFromCategory(event.category, event.venue);
    const template = auditoriumTemplate(rawType, event.venue);

    if (
      Array.isArray(event.venueLayout.blocks) &&
      event.venueLayout.blocks.length > 0
    ) {
      const allowedClasses = new Set(
        template.seatingClasses.map((item) => item.id),
      );
      const fallbackClass = template.seatingClasses[0]?.id ?? 'classic';
      const totalBlocks = event.venueLayout.blocks.length;

      const mappedBlocks: VenueConfig['blocks'] = event.venueLayout.blocks.map(
        (rawBlock, index) => {
          const b = rawBlock as Record<string, unknown>;
          const templateBlock = template.blocks[index] ?? template.blocks[0];
          const offsetSpan = (index - (totalBlocks - 1) * 0.5) * 6.4;
          const seatsPerRow =
            typeof b.seatsPerRow === 'number' ? b.seatsPerRow : 6;
          const rowLabels = Array.isArray(b.rowLabels)
            ? (b.rowLabels.filter((r) => typeof r === 'string') as string[])
            : ['A', 'B'];
          const cls = coerceSeatingClass(
            typeof b.seatClass === 'string' ? b.seatClass : fallbackClass,
            allowedClasses,
            fallbackClass,
          );

          return {
            id: typeof b.id === 'string' ? b.id : `block-${index + 1}`,
            label:
              typeof b.label === 'string' ? b.label : `Section ${index + 1}`,
            level: templateBlock?.level ?? 'riser',
            rowLabels: rowLabels.length > 0 ? rowLabels : ['A'],
            seatsPerRow,
            ...(typeof b.idPrefix === 'string' ? { idPrefix: b.idPrefix } : {}),
            ...(typeof b.seatNumberStart === 'number'
              ? { seatNumberStart: b.seatNumberStart }
              : {}),
            origin: templateBlock?.origin ?? [offsetSpan, 0.4, -4.8],
            rotationY: templateBlock?.rotationY ?? 0,
            rowSpacing: templateBlock?.rowSpacing ?? 1.34,
            seatSpacing: templateBlock?.seatSpacing ?? 0.96,
            elevationStep: templateBlock?.elevationStep ?? 0.4,
            defaultClass: cls,
          };
        },
      );

      const candidate: VenueConfig = {
        ...template,
        blocks: mappedBlocks,
      };
      if (validateVenueConfig(candidate).success) {
        return candidate;
      }
    }
    return template;
  }

  const venueType = inferVenueTypeFromCategory(event.category, event.venue);
  return auditoriumTemplate(venueType, event.venue);
}
