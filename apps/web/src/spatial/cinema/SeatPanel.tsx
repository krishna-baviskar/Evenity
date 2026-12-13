import type { EventDetails } from '@evenity/contracts';
import {
  ArrowRight,
  Armchair,
  Check,
  ChevronDown,
  ChevronUp,
  Minus,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import { useState } from 'react';

import { formatInr, multiplyPaise } from '../../lib/money.ts';
import {
  recommendSeats,
  type SeatFinderPreference,
} from '../smart-seat-finder.ts';
import type {
  GeneratedSeat,
  GeneratedVenueLayout,
  HeatmapMode,
} from '../venue-engine.ts';
import type { VenueViewQualitySummary } from '../view-quality.ts';
import { SeatViewQuality } from './SeatViewQuality.tsx';

export const classColors: Record<string, string> = {
  classic: '#b7a2ef',
  prime: '#8edfe9',
  recliner: '#e9ba76',
  vip: '#e9ba76',
  standing: '#adbfc5',
};

interface Props {
  event: EventDetails;
  layout: GeneratedVenueLayout;
  assigned: boolean;
  disabled: boolean;
  count: number | undefined;
  quantity: string;
  selected: string[];
  unavailable: ReadonlySet<string>;
  classPrices?: Record<string, number> | undefined;
  quality: VenueViewQualitySummary;
  focus?: GeneratedSeat | undefined;
  heatmap: HeatmapMode;
  setHeatmap(value: HeatmapMode): void;
  changeQuantity(value: string): void;
  choose(ids: string[]): void;
  toggle(seat: GeneratedSeat): void;
  review(): void;
  inventoryReady: boolean;
  notice: string | undefined;
  retry?: (() => void) | undefined;
  expanded: boolean;
  setExpanded(open: boolean): void;
}

const modes = [
  ['class', 'Classes'],
  ['quality', 'View quality'],
  ['availability', 'Availability'],
] as const;

export function SeatPanel(p: Props) {
  const [finder, setFinder] = useState(false);
  const [preference, setPreference] =
    useState<SeatFinderPreference>('best-overall');
  const [split, setSplit] = useState(false);
  const [suggestion, setSuggestion] = useState('');
  const score = p.focus && p.quality.bySeatId.get(p.focus.id);
  const selectedCount = p.selected.length;
  const totalCount = p.assigned ? selectedCount : (p.count ?? 0);
  const title = p.assigned ? 'Choose your seats' : 'Choose your tickets';
  const noun = p.assigned ? 'seat' : 'ticket';
  const cta = totalCount
    ? 'Book ' + totalCount + ' ' + noun + (totalCount === 1 ? '' : 's')
    : 'Select a seat';
  return (
    <aside
      className="cin-reservation cin-glass"
      data-expanded={p.expanded}
      aria-label="Ticket reservation panel"
    >
      <button
        className="cin-sheet-toggle"
        onClick={() => {
          if (!p.expanded) p.setHeatmap('availability');
          p.setExpanded(!p.expanded);
        }}
        aria-expanded={p.expanded}
      >
        {p.expanded ? 'Collapse reservation' : 'Open reservation'}
        {p.expanded ? <ChevronDown /> : <ChevronUp />}
      </button>
      <div className="cin-panel-content">
        <div className="cin-kicker">
          <span className="cin-rule" />
          Reservation
        </div>
        <h2>{title}</h2>
        <p className="cin-capacity">
          {p.event.seatsAvailable}{' '}
          {p.event.seatsAvailable === 1 ? 'seat available' : 'seats available'}
        </p>
        <div className="cin-tabs" role="radiogroup" aria-label="Seat display">
          {modes.map(([id, label]) => (
            <button
              key={id}
              role="radio"
              aria-checked={p.heatmap === id}
              onClick={() => p.setHeatmap(id)}
            >
              {label}
            </button>
          ))}
        </div>
        {p.heatmap === 'class' && p.inventoryReady && (
          <div className="cin-class-list">
            {Array.from(
              new Map(p.layout.seats.map((s) => [s.classLabel, s.classId])),
            ).map(([label, id]) => {
              const seats = p.layout.seats.filter(
                (s) => s.classLabel === label,
              );
              const rows = [...new Set(seats.map((s) => s.rowLabel))];
              const free = seats.filter((s) => !p.unavailable.has(s.id)).length;
              return (
                <div className="cin-class-row" key={label}>
                  <span
                    className="cin-class-mark"
                    style={{ background: classColors[id] }}
                  />
                  <div>
                    <strong>{label}</strong>
                    <small>
                      {rows.length === 1
                        ? 'Row ' + rows[0]
                        : 'Rows ' + rows[0] + '–' + rows.at(-1)}
                      {p.classPrices?.[id.toLowerCase()] !== undefined
                        ? ' · ' + formatInr(p.classPrices[id.toLowerCase()]!)
                        : ''}
                    </small>
                  </div>
                  {p.assigned && p.inventoryReady && <span>{free} free</span>}
                </div>
              );
            })}
          </div>
        )}
        {p.heatmap === 'quality' && (
          <SeatViewQuality seatId={p.focus?.id} quality={score} />
        )}
        {p.heatmap === 'availability' && !p.assigned && (
          <p>
            {p.event.seatsAvailable}{' '}
            {p.event.seatsAvailable === 1 ? 'ticket' : 'tickets'} available
          </p>
        )}
        {p.heatmap === 'availability' && p.assigned && (
          <>
            <dl className="cin-facts">
              <div>
                <dt>Available</dt>
                <dd>
                  {p.inventoryReady
                    ? p.layout.seats.length - p.unavailable.size
                    : '…'}
                </dd>
              </div>
              <div>
                <dt>Unavailable</dt>
                <dd>{p.inventoryReady ? p.unavailable.size : '…'}</dd>
              </div>
              <div>
                <dt>Selected</dt>
                <dd>{selectedCount}</dd>
              </div>
            </dl>
            {p.inventoryReady && (
              <div
                className="cin-seat-picker"
                role="group"
                aria-label="Seat availability"
              >
                {p.layout.seats.map((seat) => {
                  const unavailable = p.unavailable.has(seat.id);
                  const selected = p.selected.includes(seat.id);
                  return (
                    <button
                      key={seat.id}
                      aria-label={
                        seat.id + (unavailable ? ' unavailable' : ' available')
                      }
                      aria-pressed={selected}
                      disabled={unavailable || p.disabled}
                      onClick={() => p.toggle(seat)}
                    >
                      {selected && <Check size={12} />}
                      {seat.id}
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}
        <div className="cin-legend">
          {p.assigned ? (
            <>
              <span>
                <i /> Unavailable
              </span>
              <span>
                <Check size={13} /> Selected
              </span>
            </>
          ) : (
            <span>General admission · example sightlines only</span>
          )}
        </div>
        <div className="cin-selection">
          <div className="cin-spread">
            <strong>{p.assigned ? 'Your seats' : 'Tickets'}</strong>
            <div className="cin-stepper">
              <button
                aria-label="Decrease ticket quantity"
                disabled={p.disabled || (p.count ?? 1) <= 1}
                onClick={() => p.changeQuantity(String((p.count ?? 1) - 1))}
              >
                <Minus />
              </button>
              <input
                aria-label="Ticket quantity"
                inputMode="numeric"
                value={p.quantity}
                disabled={p.disabled}
                onChange={(e) => p.changeQuantity(e.currentTarget.value)}
              />
              <button
                aria-label="Increase ticket quantity"
                disabled={
                  p.disabled || (p.count ?? 0) >= p.event.seatsAvailable
                }
                onClick={() => p.changeQuantity(String((p.count ?? 0) + 1))}
              >
                <Plus />
              </button>
            </div>
          </div>
          {p.assigned &&
            (selectedCount ? (
              <div className="cin-chips">
                {p.selected.map((id) => (
                  <button
                    key={id}
                    aria-label={'Remove seat ' + id}
                    onClick={() =>
                      p.choose(p.selected.filter((item) => item !== id))
                    }
                  >
                    {id}
                    <X size={12} />
                  </button>
                ))}
              </div>
            ) : (
              <p className="cin-empty-seats">
                <Armchair size={18} /> Select a seat in the hall.
              </p>
            ))}
          {p.assigned && (
            <>
              <button
                className="cin-finder-toggle"
                aria-expanded={finder}
                disabled={p.disabled}
                onClick={() => setFinder(!finder)}
              >
                <Sparkles size={16} />
                Best seats for me
                <ChevronDown size={15} />
              </button>
              {finder && (
                <div className="cin-finder">
                  <label>
                    Seating preference
                    <select
                      value={preference}
                      onChange={(e) =>
                        setPreference(e.target.value as SeatFinderPreference)
                      }
                    >
                      <option value="best-overall">Best overall view</option>
                      <option value="most-centred">Most centred</option>
                      <option value="closest">Closest comfortable view</option>
                      <option value="premium-comfort">Premium comfort</option>
                      <option value="group">Group seating</option>
                    </select>
                  </label>
                  {(p.count ?? 1) > 1 && (
                    <label>
                      <input
                        type="checkbox"
                        checked={split}
                        onChange={(e) => setSplit(e.target.checked)}
                      />{' '}
                      Allow split seating
                    </label>
                  )}
                  <button
                    className="cin-secondary"
                    disabled={!p.count || p.disabled}
                    onClick={() => {
                      const rec = recommendSeats(p.layout, {
                        quantity: p.count ?? 1,
                        preference,
                        unavailableIds: p.unavailable,
                        allowSplitAcrossAisle: split,
                        precomputedQuality: p.quality,
                      });
                      if (rec) p.choose(rec.seatIds);
                      setSuggestion(
                        rec?.explanation ??
                          'No matching group is available. Choose another quantity or preference.',
                      );
                    }}
                  >
                    Recommend {p.count ?? 1}{' '}
                    {(p.count ?? 1) === 1 ? 'seat' : 'seats'}
                  </button>
                  {suggestion && <p role="status">{suggestion}</p>}
                </div>
              )}
            </>
          )}
        </div>
      </div>
      <div className="cin-panel-foot">
        {p.notice && (
          <p role="status">
            {p.notice} {p.retry && <button onClick={p.retry}>Retry</button>}
          </p>
        )}
        <div className="cin-spread">
          <div>
            <strong>Total</strong>
            <small>{formatInr(p.event.ticketPriceMinor)} per ticket</small>
          </div>
          <b>
            {formatInr(multiplyPaise(p.event.ticketPriceMinor, totalCount))}
          </b>
        </div>
        <button
          className="cin-primary"
          disabled={
            p.disabled ||
            !totalCount ||
            !p.count ||
            (p.assigned && p.count !== selectedCount)
          }
          onClick={p.review}
        >
          {cta}
          <ArrowRight size={17} />
        </button>
      </div>
    </aside>
  );
}
