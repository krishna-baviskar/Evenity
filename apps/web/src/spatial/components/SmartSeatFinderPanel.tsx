import { useState } from 'react';

import {
  recommendSeats,
  type SeatFinderPreference,
  type SeatRecommendation,
} from '../smart-seat-finder.ts';
import type { GeneratedVenueLayout } from '../venue-engine.ts';
import type { VenueViewQualitySummary } from '../view-quality.ts';

const PREFERENCES: ReadonlyArray<{
  id: SeatFinderPreference;
  label: string;
}> = [
  { id: 'best-overall', label: 'Best overall view' },
  { id: 'most-centred', label: 'Most centred' },
  { id: 'closest', label: 'Closest to stage' },
  { id: 'balanced', label: 'View and comfort' },
  { id: 'premium-comfort', label: 'Premium comfort' },
  { id: 'group', label: 'Group seating' },
];

export function SmartSeatFinderPanel({
  layout,
  quantity,
  unavailableIds,
  qualitySummary,
  baseUnitPriceMinor,
  preview = false,
  onApplyRecommendation,
}: {
  layout: GeneratedVenueLayout;
  quantity: number;
  unavailableIds: ReadonlySet<string>;
  qualitySummary: VenueViewQualitySummary;
  baseUnitPriceMinor?: number | undefined;
  preview?: boolean;
  onApplyRecommendation(recommendation: SeatRecommendation): void;
}) {
  const [preference, setPreference] =
    useState<SeatFinderPreference>('best-overall');
  const [allowSplit, setAllowSplit] = useState(false);
  const [lastResult, setLastResult] = useState<
    SeatRecommendation | null | undefined
  >(undefined);

  if (layout.seats.length === 0) return null;

  function runFinder() {
    const result = recommendSeats(layout, {
      preference,
      quantity: Math.max(1, quantity),
      unavailableIds,
      allowSplitAcrossAisle: allowSplit,
      baseUnitPriceMinor,
      precomputedQuality: qualitySummary,
    });
    setLastResult(result);
    if (result) {
      onApplyRecommendation(result);
    }
  }

  return (
    <div
      className="smart-finder-card"
      role="region"
      aria-label="Smart Seat Finder"
    >
      <div className="smart-finder-header">
        <strong>Smart Seat Finder</strong>
      </div>

      <div className="field">
        <label htmlFor="seat-finder-preference">Seating preference</label>
        <select
          id="seat-finder-preference"
          value={preference}
          onChange={(event) =>
            setPreference(event.currentTarget.value as SeatFinderPreference)
          }
        >
          {PREFERENCES.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      {quantity > 1 && (
        <label className="smart-finder-checkbox">
          <input
            type="checkbox"
            checked={allowSplit}
            onChange={(event) => setAllowSplit(event.currentTarget.checked)}
          />
          <span>Allow seats across an aisle if needed</span>
        </label>
      )}

      <button
        type="button"
        className="button button-secondary button-small"
        onClick={runFinder}
      >
        Recommend {Math.max(1, quantity)}{' '}
        {Math.max(1, quantity) === 1 ? 'seat' : 'seats'}
      </button>

      {lastResult && (
        <p className="smart-finder-explanation" role="status">
          {preview
            ? 'Suggested sightlines: ' + lastResult.seatIds.join(', ')
            : lastResult.explanation}
        </p>
      )}
      {lastResult === null && (
        <p className="smart-finder-explanation" role="status">
          No contiguous group matched that quantity. Try enabling split seating
          or adjusting quantity.
        </p>
      )}
    </div>
  );
}
