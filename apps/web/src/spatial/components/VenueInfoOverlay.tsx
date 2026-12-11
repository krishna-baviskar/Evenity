import { formatInr } from '../../lib/money.ts';
import type { GeneratedSeat, GeneratedZone } from '../venue-engine.ts';

export function VenueInfoOverlay({
  venueName,
  venueType,
  isPreviewData,
  inspectedSeat,
  inspectedZone,
  isSeatUnavailable,
  unitPriceMinor,
  viewQualityScore,
  viewQualityBand,
}: {
  venueName: string;
  venueType: string;
  isPreviewData: boolean;
  inspectedSeat?: GeneratedSeat | undefined;
  inspectedZone?: GeneratedZone | undefined;
  isSeatUnavailable?: boolean | undefined;
  unitPriceMinor?: number | undefined;
  viewQualityScore?: number | undefined;
  viewQualityBand?: string | undefined;
}) {
  return (
    <div className="venue-hud-overlay" aria-live="polite">
      <div className="venue-hud-badges">
        <span className="venue-badge">
          {venueType.toUpperCase()} · {venueName}
        </span>
        {isPreviewData && (
          <span className="venue-badge venue-badge-preview">
            Preview layout · Example sightlines
          </span>
        )}
      </div>

      {inspectedSeat && (
        <div className="venue-seat-tooltip" data-testid="seat-inspector-card">
          <div className="venue-seat-tooltip-head">
            <strong>Seat {inspectedSeat.id}</strong>
            <span className="venue-class-pill">{inspectedSeat.classLabel}</span>
          </div>
          <p>
            {inspectedSeat.blockLabel} · Row {inspectedSeat.rowLabel}
          </p>
          <div className="venue-seat-tooltip-meta">
            <span>
              {isPreviewData
                ? 'Example sightline'
                : isSeatUnavailable
                  ? 'Unavailable (Reserved)'
                  : 'Available'}
            </span>
            {unitPriceMinor !== undefined && (
              <span>{formatInr(unitPriceMinor)}</span>
            )}
            {viewQualityScore !== undefined && (
              <span>
                View {viewQualityScore}/100
                {viewQualityBand ? ` (${viewQualityBand})` : ''}
              </span>
            )}
          </div>
        </div>
      )}

      {!inspectedSeat && inspectedZone && (
        <div className="venue-seat-tooltip" data-testid="zone-inspector-card">
          <div className="venue-seat-tooltip-head">
            <strong>{inspectedZone.label}</strong>
            <span className="venue-class-pill">{inspectedZone.classLabel}</span>
          </div>
          <p>
            General admission standing/viewing area — previewing zone sightline
            (no individual assigned seat).
          </p>
          {unitPriceMinor !== undefined && (
            <div className="venue-seat-tooltip-meta">
              <span>{formatInr(unitPriceMinor)}</span>
              {viewQualityScore !== undefined && (
                <span>View {viewQualityScore}/100</span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
