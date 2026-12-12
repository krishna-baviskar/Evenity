import { Eye, X } from 'lucide-react';
import { useState } from 'react';

import { formatInr } from '../../lib/money.ts';
import { Dialog } from '../../ui/Dialog.tsx';
import type { GeneratedVenueLayout } from '../venue-engine.ts';
import {
  VIEW_QUALITY_DISCLAIMER,
  type VenueViewQualitySummary,
} from '../view-quality.ts';

function focalDistanceMetres(
  seatPos: readonly [number, number, number],
  focalPos: readonly [number, number, number],
): string {
  const dx = seatPos[0] - focalPos[0];
  const dy = seatPos[1] - focalPos[1];
  const dz = seatPos[2] - focalPos[2];
  return Math.hypot(dx, dy, dz).toFixed(1) + ' m';
}

export function SeatComparisonDialog({
  layout,
  quality,
  assigned,
  unavailable,
  selectedSeats,
  defaultSeatId,
  priceForSeat,
  onPreviewSeat,
  dismiss,
}: {
  layout: GeneratedVenueLayout;
  quality: VenueViewQualitySummary;
  assigned: boolean;
  unavailable: ReadonlySet<string>;
  selectedSeats: readonly string[];
  defaultSeatId: string | undefined;
  priceForSeat(seatClass: string): number;
  onPreviewSeat(seatId: string): void;
  dismiss(): void;
}) {
  const seats = layout.seats;
  const initialFirst = selectedSeats[0] ?? defaultSeatId ?? seats[0]?.id ?? '';
  const initialSecond =
    selectedSeats[1] ??
    seats.find(
      (s) => s.id !== initialFirst && s.rowLabel !== seats[0]?.rowLabel,
    )?.id ??
    seats.find((s) => s.id !== initialFirst)?.id ??
    initialFirst;

  const [firstId, setFirstId] = useState(initialFirst);
  const [secondId, setSecondId] = useState(initialSecond);

  const focal = layout.config.focalGeometry.position;
  const pair = [
    { label: 'First seat', id: firstId, setId: setFirstId },
    { label: 'Second seat', id: secondId, setId: setSecondId },
  ] as const;

  return (
    <Dialog
      title="Compare seat viewpoints"
      description="Compare two positions across distance, sightline geometry, class and price."
      busy={false}
      dismiss={dismiss}
    >
      <div className="cin-compare-grid">
        {pair.map(({ label, id, setId }) => {
          const seat = layout.seatsById.get(id) ?? seats[0];
          const evaluation = seat ? quality.bySeatId.get(seat.id) : undefined;
          const status = !assigned
            ? 'Example sightline'
            : seat && unavailable.has(seat.id)
              ? 'Unavailable'
              : seat && selectedSeats.includes(seat.id)
                ? 'Selected'
                : 'Available';
          const unitPrice = seat ? priceForSeat(seat.classId) : 0;

          return (
            <section
              key={label}
              className="cin-compare-card"
              aria-label={label + ' metrics'}
            >
              <label className="cin-list-label">
                {label}
                <select
                  aria-label={label}
                  value={seat?.id ?? ''}
                  onChange={(e) => setId(e.target.value)}
                >
                  {seats.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.id} · {item.classLabel} (Row {item.rowLabel})
                    </option>
                  ))}
                </select>
              </label>
              {seat && evaluation && (
                <>
                  <div className="cin-compare-head">
                    <div>
                      <strong>
                        {seat.id} · {seat.classLabel}
                      </strong>
                      <small>
                        Row {seat.rowLabel} · {status}
                      </small>
                    </div>
                    <b className="cin-compare-price">{formatInr(unitPrice)}</b>
                  </div>
                  <dl className="cin-compare-facts">
                    <div>
                      <dt>Overall view score</dt>
                      <dd>
                        <strong>{evaluation.score}/100</strong> (
                        {evaluation.band})
                      </dd>
                    </div>
                    <div>
                      <dt>Distance</dt>
                      <dd>
                        {focalDistanceMetres(seat.position, focal)} ·{' '}
                        {evaluation.factors.distance}/100
                      </dd>
                    </div>
                    <div>
                      <dt>Horizontal alignment</dt>
                      <dd>{evaluation.factors.horizontal}/100</dd>
                    </div>
                    <div>
                      <dt>Vertical angle</dt>
                      <dd>{evaluation.factors.vertical}/100</dd>
                    </div>
                    <div>
                      <dt>Sightline</dt>
                      <dd>{evaluation.factors.sightline}/100</dd>
                    </div>
                  </dl>
                  <button
                    type="button"
                    className="cin-secondary"
                    onClick={() => {
                      onPreviewSeat(seat.id);
                      dismiss();
                    }}
                  >
                    <Eye size={14} />
                    Jump 3D camera to {seat.id}
                  </button>
                </>
              )}
            </section>
          );
        })}
      </div>
      <p className="cin-compare-disclaimer">{VIEW_QUALITY_DISCLAIMER}</p>
      <button type="button" className="cin-primary" onClick={dismiss}>
        Close
        <X size={14} />
      </button>
    </Dialog>
  );
}
