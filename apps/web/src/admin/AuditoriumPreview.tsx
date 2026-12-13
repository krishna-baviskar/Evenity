import { usesAuditorium } from '../spatial/venue-resolver.ts';
import {
  Armchair,
  Box,
  Grid2X2,
  MapPin,
  RotateCcw,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { lazy, Suspense, useMemo, useState } from 'react';
import { resolveCameraTargetPose } from '../spatial/camera-math.ts';
import { BookedSeatPlan } from '../spatial/cinema/BookedSeatPlan.tsx';
import { useExperienceMode } from '../spatial/experience-mode.tsx';
import type { GeneratedVenueLayout } from '../spatial/venue-engine.ts';
import { useAppearance } from '../ui/Appearance.tsx';

const CinemaCanvas = lazy(() => import('../spatial/cinema/CinemaCanvas.tsx'));

export function AuditoriumPreview({
  immersive = false,
  layout,
  name,
  venue,
  unavailable,
  capacity,
  publishedCapacity,
}: {
  immersive?: boolean;
  layout: GeneratedVenueLayout;
  name: string;
  venue: string;
  unavailable: ReadonlySet<string>;
  capacity: number | undefined;
  publishedCapacity: number | undefined;
}) {
  const { mode, reducedMotion, notifyContextLost } = useExperienceMode();
  const { light } = useAppearance();
  const [plan, setPlan] = useState(false);
  const [reset, setReset] = useState(0);
  const [seatId, setSeatId] = useState('');
  const [windowEl, setWindowEl] = useState<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(true);
  const [large, setLarge] = useState(false);
  const seat =
    layout.seatsById.get(seatId) ??
    layout.seats[Math.floor(layout.seats.length / 2)];
  const pose = useMemo(
    () =>
      immersive && seat
        ? resolveCameraTargetPose(layout, { mode: 'seat', seatId: seat.id })
        : undefined,
    [immersive, layout, seat],
  );
  const cameraPose = useMemo(
    () => resolveCameraTargetPose(layout, { mode: 'overview' }),
    [layout],
  );
  const { venueType, dimensions } = layout.config;
  const classic = mode === 'classic' || plan || !usesAuditorium(venueType);
  const change =
    capacity !== undefined && publishedCapacity !== undefined
      ? capacity - publishedCapacity
      : 0;
  const scene = {
    layout,
    mode,
    reducedMotion,
    notifyContextLost,
    cameraPose,
    resetNonce: reset,
    unavailableSeatIds: unavailable,
  };
  return (
    <section className="studio-preview" aria-label="Auditorium preview">
      <header className="studio-preview-head">
        <div>
          <span className="studio-kicker">{venueType} preview</span>
          <h2>{name.trim() || 'Auditorium preview'}</h2>
          {venue.trim() && (
            <p>
              <MapPin size={14} />
              {venue}
            </p>
          )}
        </div>
        {mode !== 'classic' && usesAuditorium(venueType) && (
          <div
            className="studio-view-switch"
            role="group"
            aria-label="Preview display"
          >
            <button
              type="button"
              aria-pressed={!plan}
              onClick={() => setPlan(false)}
            >
              <Box size={15} />
              3D
            </button>
            <button
              type="button"
              aria-pressed={plan}
              onClick={() => setPlan(true)}
            >
              <Grid2X2 size={15} />
              Plan
            </button>
          </div>
        )}
      </header>
      <div className="studio-stage">
        {classic ? (
          <BookedSeatPlan
            layout={layout}
            bookedSeats={[]}
            activeSeat={undefined}
            label={'Seating plan with ' + layout.seats.length + ' seats'}
            unavailable={unavailable}
          />
        ) : (
          <Suspense
            fallback={
              <p className="studio-loading" role="status">
                Opening the auditorium…
              </p>
            }
          >
            <CinemaCanvas
              {...scene}
              light={light}
              seated={false}
              frameAuditorium={!immersive}
              {...(immersive &&
                seat && {
                  preview: { pose, windowEl, active: visible, expanded: large },
                  selectedSeatIds:
                    seatId && seat.id === seatId ? [seat.id] : [],
                  onSelectSeat: (s) => {
                    setSeatId(s.id);
                    setVisible(true);
                  },
                })}
              showtime={false}
            />
          </Suspense>
        )}
        {!classic && (
          <>
            {immersive && seat && (
              <div className="studio-live" data-large={large}>
                <div>
                  <span>Live preview</span>
                  {visible && (
                    <button
                      type="button"
                      aria-label={
                        large ? 'Reduce live preview' : 'Expand live preview'
                      }
                      onClick={() => setLarge(!large)}
                    >
                      {large ? (
                        <Minimize2 size={16} />
                      ) : (
                        <Maximize2 size={16} />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={
                      visible ? 'Hide live preview' : 'Show live preview'
                    }
                    onClick={() => setVisible(!visible)}
                  >
                    {visible ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {visible && (
                  <>
                    <div className="studio-sightline" ref={setWindowEl} />
                    <div>
                      <strong>Seat {seat.id}</strong>
                      {seat.classLabel}
                    </div>
                  </>
                )}
              </div>
            )}
            <button
              className="studio-reset"
              type="button"
              aria-label="Reset preview camera"
              title="Reset preview camera"
              onClick={() => {
                setSeatId('');
                setReset((n) => n + 1);
              }}
            >
              <RotateCcw size={17} />
            </button>
          </>
        )}
      </div>
      <footer className="studio-preview-foot">
        <strong role="status" aria-label="Layout seat count">
          <Armchair size={18} />
          {layout.seats.length.toLocaleString('en-IN')} seats in layout
        </strong>
        <span>
          {Number(dimensions.width.toFixed(2))} ×{' '}
          {Number(dimensions.depth.toFixed(2))} m
        </span>
        {capacity !== undefined && (
          <span>
            Ticket capacity <b>{capacity.toLocaleString('en-IN')}</b>
            {change !== 0 && (
              <span className="studio-capacity-change">
                {' '}
                ({change > 0 ? '+' : '−'}
                {Math.abs(change).toLocaleString('en-IN')} vs published)
              </span>
            )}
          </span>
        )}
      </footer>
    </section>
  );
}
