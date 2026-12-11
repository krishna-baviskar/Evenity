import type {
  BookingDetails,
  BookingEventDetails,
  BookingResponse,
} from '@evenity/contracts';
import { Suspense, lazy, useMemo, useState } from 'react';

import { resolveCameraTargetPose, type CameraMode } from './camera-math.ts';
import { useExperienceMode } from './experience-mode.tsx';
import {
  createPreviewOccupancy,
  generateVenueLayout,
  type VenueConfig,
} from './venue-engine.ts';
import { resolveVenueConfigForEvent } from './venue-resolver.ts';
import { VenueStageSurface } from './VenueStageSurface.tsx';
import { evaluateVenueViewQuality } from './view-quality.ts';

const TicketRevealWebglCanvas = lazy(
  () => import('./TicketRevealWebglCanvas.tsx'),
);

type PostBookingTab = 'ticket-3d' | 'live-seat-3d';

export function PostBookingExperience3D({
  booking,
  event,
  category = 'cinema',
  venueConfigOverride,
  initialTab = 'ticket-3d',
}: {
  booking: BookingDetails;
  event: BookingResponse['event'] | BookingEventDetails;
  category?: string | undefined;
  venueConfigOverride?: VenueConfig | undefined;
  initialTab?: PostBookingTab | undefined;
}) {
  const { mode, webglAvailable, reducedMotion } = useExperienceMode();
  const [tab, setTab] = useState<PostBookingTab>(initialTab);
  const [cameraMode, setCameraMode] = useState<CameraMode>('seat');
  const [dimmedForShow, setDimmedForShow] = useState(true);
  const [yawOffsetRad, setYawOffsetRad] = useState(0);

  const resolvedCategory = 'category' in event ? event.category : category;

  const config = useMemo(
    () =>
      venueConfigOverride ??
      resolveVenueConfigForEvent({
        category: resolvedCategory,
        venue: event.venue,
      }),
    [event.venue, resolvedCategory, venueConfigOverride],
  );

  const layout = useMemo(() => generateVenueLayout(config), [config]);
  const qualitySummary = useMemo(
    () => evaluateVenueViewQuality(layout),
    [layout],
  );

  const persistedSeats = useMemo(
    () => booking.seatIds ?? [],
    [booking.seatIds],
  );
  const hasPersistedSeats = persistedSeats.length > 0;

  const representativeSeat = useMemo(() => {
    if (hasPersistedSeats) {
      return (
        layout.seatsById.get(persistedSeats[0]!) ??
        layout.seats[Math.floor(layout.seats.length * 0.5)]
      );
    }
    return layout.seats[Math.floor(layout.seats.length * 0.52)];
  }, [hasPersistedSeats, layout.seats, layout.seatsById, persistedSeats]);

  const [activeBookedSeatId, setActiveBookedSeatId] = useState<
    string | undefined
  >(() => persistedSeats[0] ?? representativeSeat?.id);

  const effectiveSeatId =
    activeBookedSeatId && layout.seatsById.has(activeBookedSeatId)
      ? activeBookedSeatId
      : representativeSeat?.id;
  const effectiveZone = layout.zones[0];

  const cameraPose = useMemo(
    () =>
      resolveCameraTargetPose(layout, {
        mode: cameraMode,
        seatId: effectiveSeatId,
        zoneId: effectiveZone?.id,
        yawOffsetRad: cameraMode === 'seat' ? yawOffsetRad : 0,
      }),
    [cameraMode, effectiveSeatId, effectiveZone?.id, layout, yawOffsetRad],
  );

  const sampleOccupancy = useMemo(
    () =>
      createPreviewOccupancy(layout.seats, `post-booking-${booking.id}`, 0.18),
    [booking.id, layout.seats],
  );
  const unavailableSet = useMemo(() => {
    const next = new Set(sampleOccupancy.unavailableIds);
    for (const id of persistedSeats) next.delete(id);
    if (effectiveSeatId) next.delete(effectiveSeatId);
    return next;
  }, [effectiveSeatId, persistedSeats, sampleOccupancy.unavailableIds]);

  const activeSeatQuality = effectiveSeatId
    ? qualitySummary.bySeatId.get(effectiveSeatId)
    : effectiveZone
      ? qualitySummary.byZoneId.get(effectiveZone.id)
      : undefined;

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
          Experience from your booked seat (Live 3D)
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
              <p>
                Classic mode active — your verified reservation details appear
                on the ticket card below.
              </p>
            </div>
          )}
          <p className="post-booking-caption">
            Drag to rotate your committed Evenity pass, or step directly inside{' '}
            <strong>{event.venue}</strong> to experience the live showtime view
            from your reservation.
          </p>
        </div>
      ) : (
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
            unavailableSeatIds={unavailableSet}
            selectedSeatIds={[]}
            confirmedSeatIds={
              hasPersistedSeats
                ? persistedSeats
                : effectiveSeatId
                  ? [effectiveSeatId]
                  : []
            }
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
                Sightline {activeSeatQuality.score}/100 (
                {activeSeatQuality.band}) — {activeSeatQuality.explanation}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
