import type { EventDetails } from '@evenity/contracts';
import { Eye, Lamp, RotateCcw } from 'lucide-react';
import { lazy, Suspense, useMemo, useState } from 'react';

import { useOptionalAccountApi } from '../auth/session.tsx';
import { useEventSeatMap } from '../events/queries.ts';
import { useAppearance } from '../ui/Appearance.tsx';
import { Skeleton } from '../ui/feedback.tsx';
import { resolveCameraTargetPose, type CameraMode } from './camera-math.ts';
import { BookedSeatPlan } from './cinema/BookedSeatPlan.tsx';
import { createCinemaLayout } from './cinema/cinema-layout.ts';
import { useExperienceMode } from './experience-mode.tsx';
import {
  auditoriumTemplate,
  resolveVenueConfigForEvent,
  usesAuditorium,
} from './venue-resolver.ts';

const CinemaCanvas = lazy(() => import('./cinema/CinemaCanvas.tsx'));

const EMPTY_UNAVAILABLE = new Set<string>();

export function InlineVenueStage3D({
  event,
  compact = false,
}: {
  event: EventDetails;
  compact?: boolean;
}) {
  const api = useOptionalAccountApi();
  const { mode, webglAvailable, reducedMotion, notifyContextLost } =
    useExperienceMode();
  const { light } = useAppearance();
  const map = useEventSeatMap(api, event.id, true);
  const [cameraMode, setCameraMode] = useState<CameraMode>('overview');
  const [showtime, setShowtime] = useState(true);
  const [reset, setReset] = useState(0);

  const { layout, unavailable } = useMemo(() => {
    const resolved = resolveVenueConfigForEvent({
      category: event.category,
      venue: event.venue,
      venueLayout:
        map.data?.eventId === event.id ? map.data.venueLayout : undefined,
    });
    const config = usesAuditorium(resolved.venueType)
      ? resolved
      : auditoriumTemplate('concert');
    const seats = map.data?.eventId === event.id ? map.data.seats : undefined;
    const generated = createCinemaLayout(
      config,
      map.data?.eventId === event.id ? map.data.venueLayout : undefined,
      seats,
    );
    const taken = seats
      ? new Set(seats.filter((s) => !s.available).map((s) => s.seatId))
      : EMPTY_UNAVAILABLE;
    return { layout: generated, unavailable: taken };
  }, [event.category, event.id, event.venue, map.data]);

  const sampleSeat = useMemo(() => {
    const mid = Math.floor(layout.seats.length * 0.54);
    return layout.seats[mid];
  }, [layout.seats]);

  const pose = useMemo(
    () =>
      resolveCameraTargetPose(layout, {
        mode: cameraMode,
        seatId: sampleSeat?.id,
      }),
    [cameraMode, layout, sampleSeat?.id],
  );

  if (map.isPending && event.bookingMode === 'ASSIGNED_SEATING') {
    return <Skeleton message="Loading 3D venue…" />;
  }

  const renderWebgl = mode !== 'classic' && webglAvailable;

  return (
    <div
      className={
        'inline-venue-stage' + (compact ? ' inline-venue-stage-compact' : '')
      }
      data-venue-type={layout.config.venueType}
    >
      <div className="inline-venue-canvas">
        {renderWebgl ? (
          <Suspense
            fallback={
              <p className="inline-venue-status" role="status">
                Opening 3D auditorium…
              </p>
            }
          >
            <CinemaCanvas
              layout={layout}
              mode={mode}
              reducedMotion={reducedMotion}
              light={light}
              notifyContextLost={notifyContextLost}
              unavailableSeatIds={unavailable}
              cameraPose={pose}
              seated={cameraMode === 'seat'}
              frameAuditorium={cameraMode === 'overview'}
              showtime={showtime}
              resetNonce={reset}
            />
          </Suspense>
        ) : (
          <BookedSeatPlan
            layout={layout}
            bookedSeats={[]}
            activeSeat={cameraMode === 'seat' ? sampleSeat : undefined}
            label={'Seating plan for ' + event.name}
            unavailable={unavailable}
          />
        )}
      </div>
      <div
        className="inline-venue-toolbar"
        role="toolbar"
        aria-label="3D stage controls"
      >
        <span className="inline-venue-badge">
          {layout.config.venueType} ·{' '}
          {event.bookingMode === 'ASSIGNED_SEATING'
            ? layout.seats.length - unavailable.size + ' seats open'
            : event.seatsAvailable + ' tickets open'}
        </span>
        <div className="inline-venue-buttons">
          {sampleSeat && (
            <button
              type="button"
              className="inline-stage-btn"
              aria-pressed={cameraMode === 'seat'}
              onClick={() =>
                setCameraMode(cameraMode === 'seat' ? 'overview' : 'seat')
              }
            >
              <Eye size={13} />
              {cameraMode === 'seat' ? 'Overview' : 'Seat view'}
            </button>
          )}
          {renderWebgl && (
            <>
              <button
                type="button"
                className="inline-stage-btn"
                aria-pressed={showtime}
                aria-label="Stage lighting"
                title="Stage lighting"
                onClick={() => setShowtime((v) => !v)}
              >
                <Lamp size={13} />
              </button>
              <button
                type="button"
                className="inline-stage-btn"
                aria-label="Reset 3D camera"
                title="Reset 3D camera"
                onClick={() => {
                  setCameraMode('overview');
                  setReset((n) => n + 1);
                }}
              >
                <RotateCcw size={13} />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
