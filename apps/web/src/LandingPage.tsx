import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Clapperboard,
  Drama,
  Flame,
  Mic,
  Music,
  Search,
  ShieldCheck,
  Ticket,
  Trophy,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import { useAuth } from './auth/session.tsx';
import {
  resolveCameraTargetPose,
  type CameraMode,
} from './spatial/camera-math.ts';
import { useExperienceMode } from './spatial/experience-mode.tsx';
import {
  CINEMA_VENUE_CONFIG,
  createPreviewOccupancy,
  generateVenueLayout,
  type VenueType,
} from './spatial/venue-engine.ts';
import { resolveVenueTemplate } from './spatial/venue-resolver.ts';
import { VenueStageSurface } from './spatial/VenueStageSurface.tsx';

const classicExperiences = [
  { category: 'concert', title: 'Concerts', icon: Music },
  { category: 'sports', title: 'Sports', icon: Trophy },
  { category: 'conference', title: 'Conferences', icon: Mic },
  { category: 'theatre', title: 'Theatre', icon: Drama },
];

const immersivePortals: ReadonlyArray<{
  venueType: VenueType;
  category: string;
  title: string;
  subtitle: string;
  icon: typeof Music;
}> = [
  {
    venueType: 'cinema',
    category: 'cinema',
    title: 'Cinema',
    subtitle: 'Curved IMAX LED hall & recliner tiers',
    icon: Clapperboard,
  },
  {
    venueType: 'concert',
    category: 'concert',
    title: 'Concerts',
    subtitle: 'Arena stage, spotlights & standing floor',
    icon: Music,
  },
  {
    venueType: 'theatre',
    category: 'theatre',
    title: 'Theatre',
    subtitle: 'Proscenium arch, orchestra & balconies',
    icon: Drama,
  },
  {
    venueType: 'sports',
    category: 'sports',
    title: 'Sports',
    subtitle: 'Floodlit pitch, grandstands & skyboxes',
    icon: Trophy,
  },
  {
    venueType: 'conference',
    category: 'conference',
    title: 'Conferences',
    subtitle: 'Keynote stage & delegate auditorium',
    icon: Mic,
  },
  {
    venueType: 'festival',
    category: 'festival',
    title: 'Festivals',
    subtitle: 'Open-air stages & illuminated grounds',
    icon: Flame,
  },
];

const journey = [
  {
    title: 'Find your event',
    copy: 'Browse upcoming shows and narrow by date, venue or price.',
    icon: Search,
  },
  {
    title: 'Choose your tickets',
    copy: 'Select a quantity, review the amount and confirm your reservation.',
    icon: Ticket,
  },
  {
    title: 'Open your wallet',
    copy: 'Find your booking reference and manage tickets before the event starts.',
    icon: CalendarDays,
  },
];

export default function LandingPage() {
  const { session } = useAuth();
  const { mode, webglAvailable } = useExperienceMode();
  const [previewType, setPreviewType] = useState<VenueType>('cinema');
  const [cameraMode, setCameraMode] = useState<CameraMode>('overview');

  const isImmersive = mode !== 'classic' && webglAvailable;

  const previewLayout = useMemo(() => {
    const config = isImmersive
      ? resolveVenueTemplate(previewType)
      : CINEMA_VENUE_CONFIG;
    return generateVenueLayout(config);
  }, [isImmersive, previewType]);

  const previewOccupancy = useMemo(
    () =>
      createPreviewOccupancy(
        previewLayout.seats,
        `public-preview-${previewType}`,
      ),
    [previewLayout.seats, previewType],
  );

  const sampleSeat = useMemo(() => {
    const midIndex = Math.floor(previewLayout.seats.length * 0.54);
    return previewLayout.seats[midIndex];
  }, [previewLayout.seats]);

  const sampleZone = previewLayout.zones[0];

  const cameraPose = useMemo(
    () =>
      resolveCameraTargetPose(previewLayout, {
        mode: cameraMode,
        seatId: sampleSeat?.id,
        zoneId: sampleZone?.id,
      }),
    [cameraMode, previewLayout, sampleSeat?.id, sampleZone?.id],
  );

  if (!isImmersive) {
    return (
      <div className="landing">
        <section className="hero" data-scene="arena-entrance">
          <div className="hero-art" aria-hidden="true">
            <div className="stage-floor" />
            <div className="stage-halo" />
            <div className="stage-entry">
              <div className="stage-light" />
            </div>
          </div>
          <div className="hero-copy">
            <p className="eyebrow">Go Beyond. Go Live.</p>
            <h1>
              Don’t just book it. <span>Experience it.</span>
            </h1>
            <p>
              From the first click to the final ticket, step into a new way to
              experience live events.
            </p>
            <div className="actions">
              <Link className="button" to="/events">
                Discover events <ArrowRight size={19} aria-hidden="true" />
              </Link>
              {!session && (
                <Link className="button button-secondary" to="/register">
                  Create an account
                </Link>
              )}
            </div>
          </div>
        </section>

        <section
          className="landing-section"
          aria-labelledby="experiences-heading"
        >
          <header className="page-heading">
            <h2 id="experiences-heading">Find your kind of live</h2>
          </header>
          <div className="experience-grid">
            {classicExperiences.map(({ category, title, icon: Icon }) => (
              <Link
                key={category}
                className="experience-card"
                data-category={category}
                data-scene={category}
                to={'/events?category=' + category}
                aria-label={title}
              >
                <Icon size={29} aria-hidden="true" />
                <strong>{title}</strong>
                <ArrowUpRight
                  className="experience-arrow"
                  size={18}
                  aria-hidden="true"
                />
              </Link>
            ))}
          </div>
        </section>

        <section className="landing-section" aria-labelledby="journey-heading">
          <header className="page-heading">
            <h2 id="journey-heading">How booking works</h2>
          </header>
          <div className="journey-grid">
            {journey.map(({ title, copy, icon: Icon }) => (
              <div key={title} className="journey-card">
                <Icon size={23} aria-hidden="true" />
                <h3>{title}</h3>
                <p>{copy}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="reliability" aria-labelledby="reliability-heading">
          <ShieldCheck size={32} aria-hidden="true" />
          <div>
            <h2 id="reliability-heading">Know where your booking stands</h2>
            <ul>
              <li>Availability checked at confirmation</li>
              <li>Your original price stays on your ticket</li>
              <li>Eligible cancellations release seats back to discovery</li>
            </ul>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="landing landing-immersive">
      <section className="immersive-hero" data-scene="universe-portal">
        <div className="immersive-hero-grid">
          <div className="hero-copy">
            <p className="eyebrow">Go Beyond. Go Live.</p>
            <h1>
              Some moments can't be watched. <span>They have to be lived.</span>
            </h1>
            <p>
              Enter the venue in real-time 3D, inspect sightlines from your
              exact row or viewing zone, and reserve verified tickets.
            </p>
            <div className="actions">
              <Link className="button" to="/events">
                Explore Events <ArrowRight size={19} aria-hidden="true" />
              </Link>
              {!session && (
                <>
                  <Link className="button button-secondary" to="/login">
                    Sign In
                  </Link>
                  <Link className="button button-secondary" to="/register">
                    Create an account
                  </Link>
                </>
              )}
            </div>
          </div>

          <div className="immersive-preview-stage">
            <div
              className="immersive-venue-tabs"
              role="tablist"
              aria-label="Preview 3D environments"
            >
              {immersivePortals.map((portal) => {
                const active = previewType === portal.venueType;
                return (
                  <button
                    key={portal.venueType}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={
                      active ? 'camera-btn camera-btn-active' : 'camera-btn'
                    }
                    onClick={() => {
                      setPreviewType(portal.venueType);
                      setCameraMode('overview');
                    }}
                  >
                    {portal.title}
                  </button>
                );
              })}
            </div>

            <VenueStageSurface
              layout={previewLayout}
              eventTitle={`Evenity ${previewLayout.config.name}`}
              unavailableSeatIds={previewOccupancy.unavailableIds}
              selectedSeatIds={sampleSeat ? [sampleSeat.id] : []}
              selectedZoneId={sampleZone?.id}
              isPreviewData
              firstPersonMode={cameraMode === 'seat'}
              showCrowdAmbience={
                previewType === 'concert' || previewType === 'festival'
              }
              showAccessibleSeatMap={false}
              cameraPose={cameraPose}
              cameraMode={cameraMode}
            />

            <div className="immersive-preview-bar">
              <span>
                Public 3D preview · Sign in to view live event availability
              </span>
              <div className="actions">
                <button
                  type="button"
                  className="camera-btn"
                  onClick={() =>
                    setCameraMode(cameraMode === 'seat' ? 'overview' : 'seat')
                  }
                >
                  {cameraMode === 'seat'
                    ? 'Architectural overview'
                    : 'Preview seat sightline'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        className="landing-section"
        aria-labelledby="experiences-heading"
      >
        <header className="page-heading">
          <h2 id="experiences-heading">Enter an entertainment world</h2>
        </header>
        <div className="experience-grid experience-grid-six">
          {immersivePortals.map(
            ({ venueType, category, title, subtitle, icon: Icon }) => (
              <Link
                key={venueType}
                className="experience-card"
                data-category={category}
                data-scene={category}
                to={'/events?category=' + category}
                aria-label={title}
              >
                <Icon size={28} aria-hidden="true" />
                <strong>{title}</strong>
                <span className="experience-subtitle">{subtitle}</span>
                <ArrowUpRight
                  className="experience-arrow"
                  size={18}
                  aria-hidden="true"
                />
              </Link>
            ),
          )}
        </div>
      </section>

      <section className="reliability" aria-labelledby="reliability-heading">
        <ShieldCheck size={32} aria-hidden="true" />
        <div>
          <h2 id="reliability-heading">Authoritative booking integrity</h2>
          <ul>
            <li>Availability checked atomically at confirmation</li>
            <li>Your original booking-time price stays on your ticket</li>
            <li>Eligible cancellations release seats back to discovery</li>
          </ul>
        </div>
      </section>
    </div>
  );
}
