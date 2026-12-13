import type { EventDetails } from '@evenity/contracts';

export const LANDING_PREVIEW_LIMIT = 4;

/**
 * Deduplicate repeated screenings belonging to the same film or series,
 * preferring upcoming available records first.
 */
export function deduplicatePreviewEvents(
  events: readonly EventDetails[],
  now: number,
): EventDetails[] {
  const ordered = [...events].sort((a, b) => {
    const aUpcoming = Date.parse(a.dateTime) > now ? 0 : 1;
    const bUpcoming = Date.parse(b.dateTime) > now ? 0 : 1;
    if (aUpcoming !== bUpcoming) return aUpcoming - bUpcoming;

    const aAvail = a.seatsAvailable > 0 ? 0 : 1;
    const bAvail = b.seatsAvailable > 0 ? 0 : 1;
    if (aAvail !== bAvail) return aAvail - bAvail;

    return a.dateTime.localeCompare(b.dateTime) || a.id.localeCompare(b.id);
  });

  const seen = new Set<string>();
  const unique: EventDetails[] = [];
  for (const ev of ordered) {
    const identity = ev.seriesId ?? ev.id;
    if (seen.has(identity)) continue;
    seen.add(identity);
    unique.push(ev);
  }
  return unique;
}

/**
 * Curates up to `limit` unique events for the landing Live Events showcase,
 * prioritizing upcoming available events and balancing across distinct entertainment categories.
 */
export function selectFeaturedPreviewEvents(
  events: readonly EventDetails[],
  now: number = Date.now(),
  limit = LANDING_PREVIEW_LIMIT,
): EventDetails[] {
  if (limit <= 0 || events.length === 0) return [];

  const unique = deduplicatePreviewEvents(events, now);
  unique.sort(
    (a, b) =>
      Number(b.category.trim().toLowerCase() === 'cinema') -
      Number(a.category.trim().toLowerCase() === 'cinema'),
  );
  if (unique.length <= limit) return unique;

  const available = unique.filter((ev) => ev.seatsAvailable > 0);
  const pool = available.length >= limit ? available : unique;

  const byCategory = new Map<string, EventDetails[]>();
  for (const ev of pool) {
    const cat = ev.category.trim().toLowerCase() || 'other';
    const list = byCategory.get(cat);
    if (list) list.push(ev);
    else byCategory.set(cat, [ev]);
  }

  const queues = Array.from(byCategory.values());
  const curated: EventDetails[] = [];
  let round = 0;

  while (curated.length < limit) {
    let pickedInRound = false;
    for (const queue of queues) {
      if (curated.length >= limit) break;
      const item = queue[round];
      if (item) {
        curated.push(item);
        pickedInRound = true;
      }
    }
    if (!pickedInRound) break;
    round += 1;
  }

  return curated;
}
