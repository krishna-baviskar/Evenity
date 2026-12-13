import type {
  EventDetails,
  EventSeatMapResponse,
  ShowtimeSummary,
} from '@evenity/contracts';
import {
  Armchair,
  ArrowLeft,
  Columns2,
  Eye,
  EyeOff,
  Grid2X2,
  Lamp,
  Maximize2,
  MousePointer2,
  RotateCcw,
  Video,
  X,
} from 'lucide-react';
import { lazy, Suspense, useMemo, useRef, useState } from 'react';

import {
  bookingMessage,
  type BookingState,
} from '../../bookings/booking-state.ts';
import { VenueLoadingScreen } from '../../components/loading/VenueLoadingScreen.tsx';
import { LOADING_MESSAGES } from '../../lib/loading/index.ts';
import { formatInr } from '../../lib/money.ts';
import { parseWholeNumber } from '../../lib/numbers.ts';
import { Dialog } from '../../ui/Dialog.tsx';
import { resolveCameraTargetPose } from '../camera-math.ts';
import { useExperienceMode } from '../experience-mode.tsx';
import {
  type GeneratedSeat,
  type HeatmapMode,
  type VenueConfig,
} from '../venue-engine.ts';
import { evaluateVenueViewQuality } from '../view-quality.ts';
import { createCinemaLayout } from './cinema-layout.ts';
import { useAppearance } from '../../ui/Appearance.tsx';
import { ReservationDialogs } from './ReservationDialogs.tsx';
import { CinemaEventInfo } from './CinemaEventInfo.tsx';
import { SeatComparisonDialog } from './SeatComparisonDialog.tsx';
import { SeatPanel } from './SeatPanel.tsx';
import './cinema.css';

const VenueCanvas = lazy(() => import('./CinemaCanvas.tsx'));

interface Props {
  event: EventDetails;
  config: VenueConfig;
  seatMap: EventSeatMapResponse | undefined;
  showtimes?: readonly ShowtimeSummary[] | undefined;
  layoutLoading: boolean;
  mapFailed: boolean;
  eventFailed: boolean;
  retry(): void;
  unavailable: string | null;
  state: BookingState;
  quantity: string;
  changeQuantity(value: string): void;
  selectedSeats: string[];
  changeSeats(ids: string[]): void;
  edit(): void;
  review(tickets: number, price: number, ids?: readonly string[]): void;
  confirm(): void;
}

export function CinemaBooking(p: Props) {
  const { event, state } = p;
  const mode = useExperienceMode();
  const appearance = useAppearance();
  const assigned = event.bookingMode === 'ASSIGNED_SEATING';
  const hallName =
    p.config.venueType[0]!.toUpperCase() +
    p.config.venueType.slice(1) +
    ' auditorium';
  const stored = p.seatMap?.venueLayout;
  const inventory = p.seatMap?.seats;
  const layout = useMemo(
    () => createCinemaLayout(p.config, stored, inventory),
    [p.config, stored, inventory],
  );
  const quality = useMemo(() => evaluateVenueViewQuality(layout), [layout]);
  const available = useMemo(
    () =>
      new Set(p.seatMap?.seats.filter((s) => s.available).map((s) => s.seatId)),
    [p.seatMap],
  );
  const unavailable = useMemo(
    () =>
      new Set(
        assigned
          ? layout.seats.filter((s) => !available.has(s.id)).map((s) => s.id)
          : [],
      ),
    [available, assigned, layout],
  );
  const [heatmap, setHeatmap] = useState<HeatmapMode>('class');
  const [hovered, setHovered] = useState<GeneratedSeat>();
  const [inspected, setInspected] = useState<string>();
  const [seated, setSeated] = useState<string>();
  const [reset, setReset] = useState(0);
  const [previewOpen, setPreviewOpen] = useState(true);
  const [expandedPreview, setExpandedPreview] = useState(false);
  const [previewWindow, setPreviewWindow] = useState<HTMLDivElement | null>(
    null,
  );
  const [showList, setShowList] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [row, setRow] = useState('');
  const [sheet, setSheet] = useState(false);
  const [showtime, setShowtime] = useState(false);
  const pointer = useRef<HTMLDivElement>(null);
  const rows = useMemo(
    () => [...new Set(layout.seats.map((s) => s.rowLabel))],
    [layout],
  );
  const defaultSeat = useMemo(() => {
    const mid = rows[Math.floor(rows.length * 0.58)];
    return layout.seats
      .filter((s) => s.rowLabel === mid)
      .sort((a, b) => Math.abs(a.position[0]) - Math.abs(b.position[0]))[0];
  }, [layout, rows]);
  const hasAssignedMap =
    p.seatMap?.eventId === event.id &&
    p.seatMap.bookingMode === 'ASSIGNED_SEATING';
  const hasLayout = assigned ? hasAssignedMap : !p.layoutLoading;
  const focus = !hasLayout
    ? undefined
    : (hovered ??
      layout.seatsById.get(inspected ?? '') ??
      layout.seatsById.get(p.selectedSeats.at(-1) ?? '') ??
      defaultSeat);
  const pose = useMemo(
    () =>
      resolveCameraTargetPose(layout, {
        mode: seated ? 'seat' : 'overview',
        seatId: seated,
      }),
    [layout, seated],
  );
  const previewPose = useMemo(
    () =>
      focus &&
      resolveCameraTargetPose(layout, { mode: 'seat', seatId: focus.id }),
    [layout, focus],
  );
  const count = parseWholeNumber(p.quantity, 1, event.seatsAvailable);
  const ready = !assigned || (hasAssignedMap && !p.mapFailed);
  const blocked = !ready || p.eventFailed || Boolean(p.unavailable);
  const locked = [
    'CONFIRMED',
    'SUBMITTING',
    'REVIEWING',
    'OUTCOME_UNCERTAIN',
  ].includes(state.stage);
  const mapNotice =
    p.mapFailed || p.eventFailed
      ? 'Could not refresh availability.'
      : !ready
        ? 'Loading the seat map…'
        : undefined;
  function choose(ids: string[]) {
    if (blocked || locked) return;
    p.changeSeats(ids);
    p.changeQuantity(String(Math.max(1, ids.length)));
    p.edit();
    if (ids.length) setInspected(ids.at(-1));
  }
  function toggle(seat: GeneratedSeat) {
    setInspected(seat.id);
    if (!assigned || unavailable.has(seat.id) || blocked || locked) return;
    const selected = p.selectedSeats;
    if (selected.includes(seat.id))
      choose(selected.filter((id) => id !== seat.id));
    else if (selected.length < event.seatsAvailable)
      choose([...selected, seat.id]);
  }
  function quantity(value: string) {
    p.changeQuantity(value);
    p.edit();
    const n = parseWholeNumber(value, 1, event.seatsAvailable);
    if (n !== undefined && p.selectedSeats.length > n)
      p.changeSeats(p.selectedSeats.slice(0, n));
  }
  const checked =
    'review' in state && state.stage !== 'CONFIRMED'
      ? state.review.seatIds
      : undefined;
  const step = seated ? layout.seatsById.get(seated) : undefined;
  return (
    <div
      className="cinema-room"
      data-venue={p.config.venueType}
      data-theme={appearance.light ? 'light' : 'dark'}
      data-sheet={sheet}
    >
      <section
        className="cin-hall"
        aria-label={hallName}
        ref={pointer}
        onPointerMove={(e) => {
          const el = pointer.current;
          if (el) {
            el.style.setProperty(
              '--pointer-x',
              Math.min(window.innerWidth - 210, Math.max(8, e.clientX + 14)) +
                'px',
            );
            el.style.setProperty(
              '--pointer-y',
              Math.min(window.innerHeight - 82, e.clientY + 17) + 'px',
            );
          }
        }}
      >
        <Suspense
          fallback={
            <VenueLoadingScreen
              eventTitle={hallName}
              category="cinema"
              message={LOADING_MESSAGES.venue.architecture}
            />
          }
        >
          {hasLayout ? (
            <VenueCanvas
              layout={layout}
              mode={mode.mode}
              reducedMotion={mode.reducedMotion}
              light={appearance.light}
              notifyContextLost={mode.notifyContextLost}
              unavailableSeatIds={unavailable}
              selectedSeatIds={p.selectedSeats}
              hoveredSeatId={hovered?.id}
              heatmapMode={heatmap}
              qualityScores={quality.scoresBySeatId}
              showtime={showtime}
              onHoverSeat={setHovered}
              onSelectSeat={toggle}
              cameraPose={pose}
              seated={Boolean(seated)}
              resetNonce={reset}
              preview={{
                pose: previewPose,
                windowEl: previewWindow,
                expanded: expandedPreview,
                active: previewOpen && !locked,
              }}
              reservationOpen={locked}
            />
          ) : (
            <VenueLoadingScreen
              eventTitle={hallName}
              category="cinema"
              message={mapNotice ?? LOADING_MESSAGES.venue.architecture}
            />
          )}
        </Suspense>
        {hovered && !locked && !showList && (
          <div className="cin-tooltip" role="tooltip">
            <strong>
              {hovered.id} · {hovered.classLabel}
            </strong>
            <small>
              Row {hovered.rowLabel} · View{' '}
              {quality.scoresBySeatId.get(hovered.id)}/100
            </small>
            <small>
              {assigned
                ? unavailable.has(hovered.id)
                  ? 'Unavailable'
                  : p.selectedSeats.includes(hovered.id)
                    ? 'Selected'
                    : 'Available'
                : 'Example view'}{' '}
              · {formatInr(event.ticketPriceMinor)}
            </small>
          </div>
        )}
      </section>
      <CinemaEventInfo
        event={event}
        activeEventId={event.id}
        showtimes={p.showtimes}
      />
      <div
        className={
          'cin-preview cin-glass' +
          (expandedPreview && previewOpen ? ' cin-preview-large' : '')
        }
      >
        <div className="cin-preview-head">
          <span className="cin-kicker">
            <i className="cin-live" />
            Live preview
          </span>
          <div>
            {previewOpen && (
              <button
                title={expandedPreview ? 'Reduce preview' : 'Expand preview'}
                aria-label={
                  expandedPreview ? 'Reduce preview' : 'Expand preview'
                }
                onClick={() => setExpandedPreview(!expandedPreview)}
              >
                <Maximize2 />
              </button>
            )}
            <button
              title={previewOpen ? 'Hide preview' : 'Show preview'}
              aria-label={previewOpen ? 'Hide preview' : 'Show preview'}
              onClick={() => setPreviewOpen(!previewOpen)}
            >
              {previewOpen ? <EyeOff /> : <Eye />}
            </button>
          </div>
        </div>
        {previewOpen && (
          <>
            {focus ? (
              <div
                className="cin-preview-image"
                role="img"
                ref={setPreviewWindow}
                aria-label="Live view from seat camera"
              />
            ) : (
              <p>
                {hasLayout
                  ? 'Inspect a seat to preview its view.'
                  : (mapNotice ?? 'Loading the venue layout…')}
              </p>
            )}
            {focus && (
              <div className="cin-preview-caption">
                <Video size={14} />
                <strong>
                  {assigned ? 'Seat ' : 'View '}
                  {focus.id}
                </strong>
                <span>{focus.classLabel}</span>
              </div>
            )}
          </>
        )}
      </div>
      <div
        className="cin-tools cin-glass"
        role="toolbar"
        aria-label="Cinema camera and seats"
      >
        {seated ? (
          <button onClick={() => setSeated(undefined)}>
            <ArrowLeft />
            Back to hall
          </button>
        ) : (
          <span className="cin-orbit">
            <MousePointer2 />
            Drag to orbit
          </span>
        )}
        {step ? (
          <span className="cin-orbit">
            {step.id} · {step.classLabel}
          </span>
        ) : (
          <button disabled={!focus} onClick={() => setSeated(focus?.id)}>
            <Eye />
            View from seat
          </button>
        )}
        <button
          title="Compare seats"
          aria-label="Compare seats"
          disabled={!hasLayout || layout.seats.length < 2}
          onClick={() => {
            setHovered(undefined);
            setComparing(true);
          }}
        >
          <Columns2 />
          <span>Compare seats</span>
        </button>
        <button
          title="Seat list"
          aria-label="Seat list"
          disabled={!hasLayout}
          onClick={() => {
            setHovered(undefined);
            setRow(focus?.rowLabel ?? rows[0] ?? '');
            setShowList(true);
          }}
        >
          <Grid2X2 />
          <span>Seat list</span>
        </button>
        <button
          title="Reset camera"
          aria-label="Reset camera"
          onClick={() => {
            setSeated(undefined);
            setReset((n) => n + 1);
          }}
        >
          <RotateCcw />
        </button>
        <button
          aria-pressed={showtime}
          aria-label="Showtime lighting"
          title="Showtime lighting"
          onClick={() => setShowtime(!showtime)}
        >
          <Lamp />
        </button>
      </div>
      <SeatPanel
        event={event}
        layout={layout}
        quality={quality}
        assigned={assigned}
        disabled={blocked || locked}
        quantity={p.quantity}
        count={count}
        selected={p.selectedSeats}
        unavailable={unavailable}
        classPrices={p.seatMap?.classPrices ?? event.classPrices ?? undefined}
        focus={focus}
        heatmap={heatmap}
        setHeatmap={setHeatmap}
        changeQuantity={quantity}
        choose={choose}
        toggle={toggle}
        expanded={sheet}
        setExpanded={setSheet}
        notice={
          mapNotice ??
          p.unavailable ??
          bookingMessage(state.stage) ??
          (!count && p.quantity !== '1'
            ? 'Enter a quantity within the available inventory.'
            : undefined)
        }
        retry={p.mapFailed || p.eventFailed ? p.retry : undefined}
        inventoryReady={ready && hasLayout}
        review={() => {
          if (
            count &&
            !blocked &&
            (!assigned ||
              (p.selectedSeats.length === count &&
                p.selectedSeats.every((id) => available.has(id))))
          )
            p.review(
              count,
              event.ticketPriceMinor,
              assigned ? p.selectedSeats : undefined,
            );
        }}
      />
      {showList && (
        <Dialog
          title="Seat list"
          description={
            assigned
              ? 'Choose a row to inspect or select seats.'
              : 'Inspect example seat views for general admission.'
          }
          busy={false}
          dismiss={() => setShowList(false)}
        >
          <label className="cin-list-label">
            Row
            <select
              aria-label="Row"
              value={row}
              onChange={(e) => setRow(e.target.value)}
            >
              {rows.map((id) => (
                <option key={id}>{id}</option>
              ))}
            </select>
          </label>
          <div className="cin-list-seats">
            {layout.seats
              .filter((s) => s.rowLabel === row)
              .map((s) => {
                const status = !assigned
                  ? 'example view'
                  : unavailable.has(s.id)
                    ? 'unavailable'
                    : p.selectedSeats.includes(s.id)
                      ? 'selected'
                      : 'available';
                return (
                  <button
                    key={s.id}
                    aria-label={
                      'Seat ' + s.id + ', ' + s.classLabel + ', ' + status
                    }
                    aria-pressed={p.selectedSeats.includes(s.id)}
                    aria-disabled={
                      assigned && (blocked || unavailable.has(s.id))
                    }
                    onFocus={() => setInspected(s.id)}
                    onClick={() => toggle(s)}
                  >
                    <Armchair size={16} />
                    {s.id}
                  </button>
                );
              })}
          </div>
          {focus && (
            <p>
              {focus.id} · {focus.classLabel} · View{' '}
              {quality.scoresBySeatId.get(focus.id)}/100 ·{' '}
              {formatInr(event.ticketPriceMinor)}
            </p>
          )}
          <button className="cin-primary" onClick={() => setShowList(false)}>
            Done
            <X size={15} />
          </button>
        </Dialog>
      )}
      {comparing && (
        <SeatComparisonDialog
          layout={layout}
          quality={quality}
          assigned={assigned}
          unavailable={unavailable}
          selectedSeats={p.selectedSeats}
          defaultSeatId={focus?.id}
          priceForSeat={(seatClass) =>
            p.seatMap?.classPrices?.[seatClass.toLowerCase()] ??
            event.classPrices?.[seatClass.toLowerCase()] ??
            event.ticketPriceMinor
          }
          onPreviewSeat={(seatId) => {
            setInspected(seatId);
            setSeated(seatId);
          }}
          dismiss={() => setComparing(false)}
        />
      )}
      <ReservationDialogs
        state={state}
        event={event}
        blocked={blocked || Boolean(checked?.some((id) => !available.has(id)))}
        edit={p.edit}
        confirm={p.confirm}
        refreshSeats={p.retry}
      />
    </div>
  );
}
