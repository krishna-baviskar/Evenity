import type { BookingEventDetails } from '@evenity/contracts';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Eye,
  Lamp,
  MousePointer2,
  RotateCcw,
} from 'lucide-react';
import { lazy, Suspense, useMemo, useState } from 'react';

import { useAppearance } from '../../ui/Appearance.tsx';
import { resolveCameraTargetPose, type CameraMode } from '../camera-math.ts';
import { useExperienceMode } from '../experience-mode.tsx';
import type { GeneratedSeat, GeneratedVenueLayout } from '../venue-engine.ts';
import { evaluateSeatViewQuality } from '../view-quality.ts';
import { BookedSeatPlan } from './BookedSeatPlan.tsx';
import { CinemaEventInfo } from './CinemaEventInfo.tsx';
import { CinemaNavigation } from './CinemaNavigation.tsx';
import { SeatViewQuality } from './SeatViewQuality.tsx';
import './cinema.css';

const CinemaCanvas = lazy(() => import('./CinemaCanvas.tsx'));
const VenueCanvas = lazy(() => import('../VenueWebglCanvas.tsx'));

export function BookedAuditorium({
  event,
  bookedSeats,
  layout,
  unavailableSeatIds,
}: {
  event: BookingEventDetails;
  bookedSeats: readonly string[];
  layout: GeneratedVenueLayout;
  unavailableSeatIds: ReadonlySet<string>;
}) {
  const mode = useExperienceMode();
  const appearance = useAppearance();
  const [chosen, setChosen] = useState(bookedSeats[0]);
  const [camera, setCamera] = useState<CameraMode>(
    bookedSeats.length ? 'seat' : 'overview',
  );
  const [reset, setReset] = useState(0);
  const [showtime, setShowtime] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const activeSeatId =
    chosen && bookedSeats.includes(chosen) ? chosen : bookedSeats[0];
  const seat = activeSeatId ? layout.seatsById.get(activeSeatId) : undefined;
  const quality = useMemo(
    () => seat && evaluateSeatViewQuality(seat, layout.config),
    [layout, seat],
  );
  const pose = useMemo(
    () =>
      resolveCameraTargetPose(layout, { mode: camera, seatId: activeSeatId }),
    [layout, camera, activeSeatId],
  );
  const seated = camera === 'seat';
  const type = layout.config.venueType;
  const isCinemaHall = type === 'cinema' || type === 'theatre';
  function visit(id: string) {
    if (!bookedSeats.includes(id)) return;
    setChosen(id);
    setCamera('seat');
  }
  const scene = {
    layout,
    mode: mode.mode,
    reducedMotion: mode.reducedMotion,
    notifyContextLost: mode.notifyContextLost,
    unavailableSeatIds,
    confirmedSeatIds: bookedSeats,
    cameraPose: pose,
    resetNonce: reset,
    onSelectSeat: (target: GeneratedSeat) => visit(target.id),
  };
  return (
    <div
      className="cinema-room cin-booked-room"
      data-venue={type}
      data-theme={appearance.light ? 'light' : 'dark'}
    >
      <section
        className="cin-hall"
        aria-label={
          type === 'cinema'
            ? 'Cinema auditorium'
            : type === 'theatre'
              ? 'Theatre auditorium'
              : 'Venue experience'
        }
      >
        {mode.mode === 'classic' ? (
          <BookedSeatPlan
            layout={layout}
            bookedSeats={bookedSeats}
            activeSeat={seat}
          />
        ) : (
          <Suspense
            fallback={
              <p className="cin-loading" role="status">
                Opening the hall…
              </p>
            }
          >
            {isCinemaHall ? (
              <CinemaCanvas
                {...scene}
                activeBookedSeatId={activeSeatId}
                seated={seated}
                light={appearance.light}
                showtime={showtime}
              />
            ) : (
              <VenueCanvas
                {...scene}
                eventTitle={event.name}
                selectedSeatIds={[]}
                heatmapMode="class"
                firstPersonMode={seated}
                dimmedForShow={showtime}
                intenseLighting={mode.intenseLighting}
                showCrowdAmbience={type === 'concert' || type === 'festival'}
                cameraMode={camera}
              />
            )}
          </Suspense>
        )}
      </section>
      <CinemaNavigation appearance={appearance} booked />
      <CinemaEventInfo event={event} />
      {mode.webglAvailable && (
        <div
          className="cin-tools cin-glass"
          role="toolbar"
          aria-label="Auditorium camera"
        >
          <span className="cin-orbit">
            <MousePointer2 />
            {seated ? 'Drag to look around' : 'Drag to orbit'}
          </span>
          {seated ? (
            <button onClick={() => setCamera('overview')}>
              <ArrowLeft />
              Back to hall
            </button>
          ) : (
            seat && (
              <button onClick={() => setCamera('seat')}>
                <Eye />
                View from booked seat
              </button>
            )
          )}
          <button
            aria-label="Reset camera"
            title="Reset camera"
            onClick={() => setReset((n) => n + 1)}
          >
            <RotateCcw />
          </button>
          <button
            aria-label="Showtime lighting"
            title="Showtime lighting"
            aria-pressed={showtime}
            onClick={() => setShowtime(!showtime)}
          >
            <Lamp />
          </button>
        </div>
      )}
      <aside
        className="cin-reservation cin-glass cin-booked-quality"
        aria-label={seat ? 'Booked seat view quality' : 'General admission'}
        data-expanded={expanded}
      >
        <button
          className="cin-sheet-toggle"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          <span>
            {seat
              ? expanded
                ? 'Hide view quality'
                : 'Show view quality'
              : 'General admission'}
          </span>
          {!expanded && seat && quality && (
            <span>
              {seat.id} · {quality.score}/100
            </span>
          )}
          {expanded ? <ChevronDown /> : <ChevronUp />}
        </button>
        <div className="cin-panel-content">
          {seat ? (
            <>
              <h2>View quality</h2>
              {bookedSeats.length > 1 && (
                <label className="cin-list-label">
                  Booked seat
                  <select
                    value={activeSeatId}
                    onChange={(e) => visit(e.currentTarget.value)}
                  >
                    {bookedSeats.map((id) => (
                      <option key={id}>{id}</option>
                    ))}
                  </select>
                </label>
              )}
              <SeatViewQuality seatId={seat.id} quality={quality} />
            </>
          ) : (
            <>
              <h2>General admission</h2>
              <p>This ticket has no assigned seat.</p>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
