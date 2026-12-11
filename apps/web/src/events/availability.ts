import type { EventDetails } from '@evenity/contracts';

export function eventAvailability(
  event: Pick<EventDetails, 'dateTime' | 'seatsAvailable'>,
  now: number,
) {
  if (Date.parse(event.dateTime) <= now) return 'Event started';
  if (event.seatsAvailable === 0) return 'Sold out';
  return null;
}
