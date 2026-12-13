import { lazy, Suspense, useState } from 'react';

import { useReducedMotion } from '../../hooks/useReducedMotion.ts';
import { LOADING_MESSAGES } from '../../lib/loading/index.ts';
import { useExperienceMode } from '../../spatial/experience-mode.tsx';
import '../../styles/loading.css';
import { useAppearance } from '../../ui/Appearance.tsx';
import { LoadingProgress } from './LoadingProgress.tsx';
import type { VenueVisualKind } from './VenueAssemblyScene.tsx';

const LazyVenueAssemblyScene = lazy(() => import('./VenueAssemblyScene.tsx'));

export function mapCategoryToVenueKind(
  categoryOrKind?: string | null,
): VenueVisualKind {
  const value = (categoryOrKind ?? '').toUpperCase();
  if (value.includes('CONCERT') || value.includes('MUSIC')) return 'concert';
  if (value.includes('THEATRE') || value.includes('ARTS')) return 'theatre';
  if (value.includes('COMEDY')) return 'comedy';
  if (value.includes('CONFERENCE')) return 'conference';
  return 'cinema';
}

function VenueBlueprintSvg({
  kind,
  light,
}: {
  readonly kind: VenueVisualKind;
  readonly light: boolean;
}) {
  const accent = light ? '#845316' : '#D8B477';
  const tierColor = light
    ? 'rgba(23, 35, 47, 0.25)'
    : 'rgba(216, 180, 119, 0.28)';

  return (
    <svg
      width="220"
      height="120"
      viewBox="0 0 220 120"
      fill="none"
      aria-hidden="true"
    >
      {kind === 'cinema' || kind === 'conference' ? (
        <path
          d="M42 22 C85 12, 135 12, 178 22"
          stroke={accent}
          strokeWidth="3"
          strokeLinecap="round"
        />
      ) : (
        <ellipse
          cx="110"
          cy="24"
          rx="44"
          ry="12"
          stroke={accent}
          strokeWidth="2.5"
        />
      )}
      <path
        d="M48 48 C88 40, 132 40, 172 48"
        stroke={tierColor}
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray="6 6"
      />
      <path
        d="M36 68 C86 58, 134 58, 184 68"
        stroke={tierColor}
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray="6 6"
      />
      <path
        d="M26 88 C84 76, 136 76, 194 88"
        stroke={tierColor}
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray="6 6"
      />
    </svg>
  );
}

interface VenueLoadingScreenProps {
  readonly eventTitle?: string | undefined;
  readonly category?: string | null | undefined;
  readonly message?: string;
  readonly stage?: string | undefined;
  readonly progress?: number | null | undefined;
}

export function VenueLoadingScreen({
  eventTitle,
  category,
  message = LOADING_MESSAGES.venue.architecture,
  stage,
  progress = null,
}: VenueLoadingScreenProps) {
  const { light } = useAppearance();
  const { reducedMotion } = useReducedMotion();
  const experience = useExperienceMode();
  const [sceneReady, setSceneReady] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  const isJsdom =
    typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);
  const kind = mapCategoryToVenueKind(category);
  const allowWebgl =
    !isJsdom &&
    !reducedMotion &&
    !contextLost &&
    experience.webglAvailable &&
    experience.mode !== 'classic';

  return (
    <section
      className="ev-venue-loader ev-route-stage"
      data-testid="route-fallback-venue"
      data-theme={light ? 'light' : 'dark'}
      role="status"
      aria-live="polite"
      aria-label="Entering the Experience"
    >
      <div className="ev-venue-loader-card">
        <span className="ev-loader-eyebrow">ENTERING THE EXPERIENCE</span>
        <h2 className="ev-loader-heading">
          {eventTitle ?? 'Assembling interactive venue'}
        </h2>

        <div
          className="ev-venue-stage-preview"
          style={{ position: 'relative' }}
        >
          <div
            style={{
              opacity: allowWebgl && sceneReady ? 0 : 1,
              transition: 'opacity 200ms ease',
            }}
          >
            <VenueBlueprintSvg kind={kind} light={light} />
          </div>
          {allowWebgl ? (
            <div style={{ position: 'absolute', inset: 0 }}>
              <Suspense fallback={null}>
                <LazyVenueAssemblyScene
                  kind={kind}
                  light={light}
                  reducedMotion={reducedMotion}
                  onReady={() => setSceneReady(true)}
                  onContextLost={() => setContextLost(true)}
                />
              </Suspense>
            </div>
          ) : null}
        </div>

        <LoadingProgress
          message={message}
          progress={progress}
          stage={stage}
          light={light}
          announce={false}
        />
      </div>
    </section>
  );
}
