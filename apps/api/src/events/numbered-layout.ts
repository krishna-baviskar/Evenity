import { InvalidRequest } from '../http/errors.ts';
import type { VenueConfiguration } from './venue-seating.ts';

export function numberedLayout(
  capacity: number,
  category: string,
  venue?: VenueConfiguration,
): VenueConfiguration {
  if (venue?.bookingMode === 'ASSIGNED_SEATING') return venue;
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 2000)
    throw new InvalidRequest(
      'Assigned seating requires between 1 and 2000 seats.',
    );
  const venueType =
    venue?.venueType ??
    (/cinema|movie|film/i.test(category)
      ? 'cinema'
      : /theatre|comedy|musical|performing/i.test(category)
        ? 'theatre'
        : /conference/i.test(category)
          ? 'conference'
          : /sport/i.test(category)
            ? 'sports'
            : /festival/i.test(category)
              ? 'festival'
              : 'concert');
  const blocks: NonNullable<VenueConfiguration['blocks']> = [];
  // Keep a twelve-row, three-bank cinema with continuous numbering across aisles.
  const width =
    capacity === 180
      ? 15
      : Math.min(
          capacity,
          60,
          Math.max(12, Math.ceil(Math.sqrt(capacity * 1.25))),
        );
  const rows = Math.floor(capacity / width);
  const label = (i: number) =>
    i < 26
      ? String.fromCharCode(65 + i)
      : 'A' + String.fromCharCode(65 + i - 26);
  for (let start = 0; start < rows; start += 26) {
    const rowLabels = Array.from(
      { length: Math.min(rows - start, 26) },
      (_, i) => label(start + i),
    );
    const wing = width >= 12 ? Math.floor(width / 4) : 0;
    const banks = wing ? [wing, width - 2 * wing, wing] : [width];
    let seatNumberStart = 1;
    for (const [i, seatsPerRow] of banks.entries()) {
      const id = ['left', 'centre', 'right'][banks.length === 1 ? 1 : i]!;
      blocks.push({
        id: id + start,
        label: id,
        rowLabels,
        seatsPerRow,
        seatNumberStart,
        seatClass: 'prime',
      });
      seatNumberStart += seatsPerRow;
    }
  }
  if (capacity % width)
    blocks.push({
      id: 'remaining',
      label: 'Side section',
      rowLabels: [label(rows)],
      seatsPerRow: capacity % width,
      seatClass: 'prime',
    });
  return { bookingMode: 'ASSIGNED_SEATING', venueType, blocks };
}
