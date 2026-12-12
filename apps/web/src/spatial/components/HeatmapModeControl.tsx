import type { HeatmapMode } from '../venue-engine.ts';

const MODES: ReadonlyArray<{ id: HeatmapMode; label: string }> = [
  { id: 'class', label: 'Seating class' },
  { id: 'quality', label: 'View quality' },
  { id: 'availability', label: 'Availability' },
];

export function HeatmapModeControl({
  mode,
  onChange,
  showAvailability = true,
}: {
  mode: HeatmapMode;
  onChange(next: HeatmapMode): void;
  showAvailability?: boolean;
}) {
  return (
    <div className="heatmap-control">
      <div
        className="heatmap-tabs"
        role="radiogroup"
        aria-label="Seat visualization mode"
      >
        {MODES.filter(
          (item) => showAvailability || item.id !== 'availability',
        ).map((item) => {
          const checked = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={checked}
              className={
                checked ? 'heatmap-tab heatmap-tab-active' : 'heatmap-tab'
              }
              onClick={() => onChange(item.id)}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <ul className="heatmap-legend" aria-label="Seat visualization legend">
        {mode === 'class' && (
          <>
            <li>
              <span className="legend-swatch legend-classic" aria-hidden="true">
                ◆
              </span>{' '}
              Classic (Lilac · Tier 1)
            </li>
            <li>
              <span className="legend-swatch legend-prime" aria-hidden="true">
                ▲
              </span>{' '}
              Prime (Cyan · Tier 2)
            </li>
            <li>
              <span className="legend-swatch legend-vip" aria-hidden="true">
                ★
              </span>{' '}
              VIP / Recliner (Amber · Tier 3)
            </li>
          </>
        )}
        {mode === 'quality' && (
          <>
            <li>
              <span
                className="legend-swatch legend-excellent"
                aria-hidden="true"
              >
                ●
              </span>{' '}
              Excellent (82–100)
            </li>
            <li>
              <span className="legend-swatch legend-good" aria-hidden="true">
                ◐
              </span>{' '}
              Good (66–81)
            </li>
            <li>
              <span
                className="legend-swatch legend-moderate"
                aria-hidden="true"
              >
                ◑
              </span>{' '}
              Moderate (48–65)
            </li>
            <li>
              <span className="legend-swatch legend-poor" aria-hidden="true">
                ○
              </span>{' '}
              Poor (0–47)
            </li>
          </>
        )}
        {mode === 'availability' && (
          <>
            <li>
              <span
                className="legend-swatch legend-available"
                aria-hidden="true"
              >
                ●
              </span>{' '}
              Available (Illuminated)
            </li>
            <li>
              <span
                className="legend-swatch legend-selected"
                aria-hidden="true"
              >
                ✦
              </span>{' '}
              Selected (Pink beam)
            </li>
            <li>
              <span
                className="legend-swatch legend-unavailable"
                aria-hidden="true"
              >
                ×
              </span>{' '}
              Unavailable (Subdued)
            </li>
          </>
        )}
      </ul>
    </div>
  );
}
