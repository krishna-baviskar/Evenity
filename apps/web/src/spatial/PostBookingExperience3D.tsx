import type {
  BookingDetails,
  BookingEventDetails,
  BookingResponse,
} from '@evenity/contracts';
import { Suspense, lazy, useMemo, useState } from 'react';

import { BookedVenue } from './BookedVenue.tsx';
import { resolveCameraTargetPose, type CameraMode } from './camera-math.ts';
import { useExperienceMode } from './experience-mode.tsx';
import type { GeneratedVenueLayout } from './venue-engine.ts';
import { VenueStageSurface } from './VenueStageSurface.tsx';
import { evaluateVenueViewQuality } from './view-quality.ts';

const TicketRevealWebglCanvas = lazy(
  () => import('./TicketRevealWebglCanvas.tsx'),
);

type PostBookingTab = 'ticket-3d' | 'live-seat-3d';
type TicketEvent = BookingResponse['event'] | BookingEventDetails;

export function PostBookingExperience3D({
  booking,
  event,
  category = 'cinema',
}: {
  booking: BookingDetails;
  event: TicketEvent;
  category?: string | undefined;
}) {
  const { mode, webglAvailable, reducedMotion } = useExperienceMode();
  const [tab, setTab] = useState<PostBookingTab>('ticket-3d');
  const [cameraMode, setCameraMode] = useState<CameraMode>('seat');
  const render3D = mode !== 'classic' && webglAvailable;

  return (
    <div
      className="post-booking-showcase"
      data-testid="post-booking-3d-showcase"
    >
      <div
        className="post-booking-tabs"
        role="toolbar"
        aria-label="Post-booking 3D experience"
      >
        <button
          type="button"
          className={
            tab === 'ticket-3d' ? 'camera-btn camera-btn-active' : 'camera-btn'
          }
          aria-pressed={tab === 'ticket-3d'}
          onClick={() => setTab('ticket-3d')}
        >
          3D Architectural Ticket
        </button>
        <button
          type="button"
          className={
            tab === 'live-seat-3d'
              ? 'camera-btn camera-btn-active'
              : 'camera-btn'
          }
          aria-pressed={tab === 'live-seat-3d'}
          onClick={() => {
            setTab('live-seat-3d');
            setCameraMode('seat');
          }}
        >
          {booking.seatIds?.length
            ? 'Experience from your booked seat (Live 3D)'
            : 'Explore the venue (Live 3D)'}
        </button>
      </div>

      {tab === 'ticket-3d' ? (
        <div className="ticket-3d-stage">
          {render3D ? (
            <Suspense
              fallback={
                <div className="venue-classic-poster" role="status">
                  Preparing 3D titanium pass…
                </div>
              }
            >
              <TicketRevealWebglCanvas
                booking={booking}
                event={event}
                reducedMotion={reducedMotion}
              />
            </Suspense>
          ) : (
            <div className="venue-classic-poster">
              <p>Your ticket shows your reservation details.</p>
            </div>
          )}
          <p className="post-booking-caption">
            Drag to rotate your committed Evenity pass, or step directly inside{' '}
            <strong>{event.venue}</strong> to experience the live showtime view
            from your reservation.
          </p>
        </div>
      ) : (
        <BookedVenue
          booking={booking}
          venue={event.venue}
          category={'category' in event ? event.category : category}
        >
          {(venue) => (
            <BookedSeatView
              {...venue}
              booking={booking}
              event={event}
              cameraMode={cameraMode}
              setCameraMode={setCameraMode}
              render3D={render3D}
            />
          )}
        </BookedVenue>
      )}
    </div>
  );
}

function BookedSeatView({
  booking,
  event,
  layout,
  unavailableSeatIds,
  cameraMode,
  setCameraMode,
  render3D,
}: {
  booking: BookingDetails;
  event: TicketEvent;
  layout: GeneratedVenueLayout;
  unavailableSeatIds: ReadonlySet<string>;
  cameraMode: CameraMode;
  setCameraMode(mode: CameraMode): void;
  render3D: boolean;
}) {
  const [activeBookedSeatId, setActiveBookedSeatId] = useState(
    booking.seatIds?.[0],
  );
  const [dimmedForShow, setDimmedForShow] = useState(true);
  const [yawOffsetRad, setYawOffsetRad] = useState(0);
  const qualitySummary = useMemo(
    () => evaluateVenueViewQuality(layout),
    [layout],
  );
  const persistedSeats = booking.seatIds ?? [];
  const hasPersistedSeats = persistedSeats.length > 0;
  const effectiveSeatId = hasPersistedSeats
    ? (activeBookedSeatId ?? persistedSeats[0])
    : layout.seats[Math.floor(layout.seats.length * 0.52)]?.id;
  const effectiveZone = layout.zones[0];
  const cameraPose = useMemo(
    () =>
      resolveCameraTargetPose(layout, {
        mode: cameraMode,
        seatId: effectiveSeatId,
        zoneId: effectiveZone?.id,
        yawOffsetRad: cameraMode === 'seat' ? yawOffsetRad : 0,
      }),
    [layout, cameraMode, effectiveSeatId, effectiveZone?.id, yawOffsetRad],
  );
  const activeSeatQuality = effectiveSeatId
    ? qualitySummary.bySeatId.get(effectiveSeatId)
    : effectiveZone
      ? qualitySummary.byZoneId.get(effectiveZone.id)
      : undefined;
  return (
    <div className="post-booking-live-venue">
      <div className="post-booking-live-header">
        <div>
          <strong>
            {hasPersistedSeats
              ? `Live Showtime View · Reserved ${persistedSeats.length === 1 ? 'Seat' : 'Seats'} ${persistedSeats.join(', ')}`
              : `Live Showtime Preview · ${event.venue} (General Admission)`}
          </strong>
          <p className="spatial-mode-note">
            {hasPersistedSeats
              ? 'Your exact confirmed seats are highlighted in emerald inside the 3D venue.'
              : 'General admission reservation — previewing live showtime ambiance from a representative viewing position.'}
          </p>
        </div>

        <div className="camera-hud-row">
          {hasPersistedSeats &&
            persistedSeats.map((seatId) => (
              <button
                key={seatId}
                type="button"
                className={
                  effectiveSeatId === seatId && cameraMode === 'seat'
                    ? 'camera-btn camera-btn-active'
                    : 'camera-btn'
                }
                onClick={() => {
                  setActiveBookedSeatId(seatId);
                  setYawOffsetRad(0);
                  setCameraMode('seat');
                }}
              >
                Seat {seatId} view
              </button>
            ))}

          <button
            type="button"
            className={
              cameraMode === 'arrival'
                ? 'camera-btn camera-btn-active'
                : 'camera-btn'
            }
            onClick={() => setCameraMode('arrival')}
          >
            Entrance aisle walk-in
          </button>

          <button
            type="button"
            className={
              cameraMode === 'overview'
                ? 'camera-btn camera-btn-active'
                : 'camera-btn'
            }
            onClick={() => setCameraMode('overview')}
          >
            Venue overview (see my seat)
          </button>

          <button
            type="button"
            className="camera-btn"
            aria-pressed={dimmedForShow}
            onClick={() => setDimmedForShow((v) => !v)}
          >
            {dimmedForShow ? 'House lights up' : 'House lights dimmed'}
          </button>
        </div>
      </div>

      <VenueStageSurface
        layout={layout}
        eventTitle={event.name}
        unavailableSeatIds={unavailableSeatIds}
        selectedSeatIds={[]}
        confirmedSeatIds={persistedSeats}
        selectedZoneId={effectiveZone?.id}
        qualityScores={qualitySummary.scoresBySeatId}
        qualityBands={qualitySummary.bandsBySeatId}
        isPreviewData={!hasPersistedSeats}
        unitPriceMinor={booking.unitPriceMinor}
        firstPersonMode={cameraMode === 'seat'}
        dimmedForShow={dimmedForShow}
        showCrowdAmbience={
          layout.config.venueType === 'concert' ||
          layout.config.venueType === 'festival'
        }
        showAccessibleSeatMap={false}
        cameraPose={cameraPose}
        cameraMode={cameraMode}
      />

      <div className="post-booking-live-footer">
        {cameraMode === 'seat' && render3D && (
          <div
            className="camera-hud-row"
            role="group"
            aria-label="360-degree seated look"
          >
            <button
              type="button"
              className="camera-btn"
              onClick={() => setYawOffsetRad((y) => y + 0.35)}
            >
              Look left
            </button>
            <button
              type="button"
              className="camera-btn"
              onClick={() => setYawOffsetRad(0)}
            >
              Look stage centre
            </button>
            <button
              type="button"
              className="camera-btn"
              onClick={() => setYawOffsetRad((y) => y - 0.35)}
            >
              Look right
            </button>
          </div>
        )}
        {activeSeatQuality && (
          <span className="venue-badge">
            Sightline {activeSeatQuality.score}/100 ({activeSeatQuality.band}) —{' '}
            {activeSeatQuality.explanation}
          </span>
        )}
      </div>
    </div>
  );
}
