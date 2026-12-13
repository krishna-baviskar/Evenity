import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';

import { useReducedMotion } from '../../hooks/useReducedMotion.ts';
import { LOADING_MESSAGES } from '../../lib/loading/index.ts';
import { useExperienceMode } from '../../spatial/experience-mode.tsx';
import '../../styles/loading.css';
import { useAppearance } from '../../ui/Appearance.tsx';
import { EvenityTicketMark } from './EvenityTicketMark.tsx';
import { LoadingProgress } from './LoadingProgress.tsx';

const LazySplashTicketScene = lazy(() => import('./SplashTicketScene.tsx'));

const MAX_ROTATE_X_DEG = 3.8;
const MAX_ROTATE_Y_DEG = 5.4;

export interface PointerOffsetInput {
  readonly normalizedX: number;
  readonly normalizedY: number;
}

export function clampSplashPointerOffset(
  pointer: PointerOffsetInput | null,
  options: { readonly reducedMotion: boolean; readonly isTouch: boolean },
): { readonly rotateXDeg: number; readonly rotateYDeg: number } {
  if (!pointer || options.reducedMotion || options.isTouch) {
    return { rotateXDeg: 0, rotateYDeg: 0 };
  }

  const nx = Math.max(-1, Math.min(1, pointer.normalizedX));
  const ny = Math.max(-1, Math.min(1, pointer.normalizedY));

  return {
    rotateXDeg: Number((-ny * MAX_ROTATE_X_DEG).toFixed(3)),
    rotateYDeg: Number((nx * MAX_ROTATE_Y_DEG).toFixed(3)),
  };
}

function isJsdomEnvironment(): boolean {
  return typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);
}

function isTouchDevice(): boolean {
  if (
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function'
  ) {
    return false;
  }
  return window.matchMedia('(pointer: coarse)').matches;
}

export interface CinematicSplashScreenProps {
  readonly ready: boolean;
  readonly message?: string;
  readonly progress?: number | null | undefined;
  readonly stage?: string | undefined;
  readonly onExited?: (() => void) | undefined;
}

export function CinematicSplashScreen({
  ready,
  message = LOADING_MESSAGES.bootstrap.initial,
  progress = null,
  stage,
  onExited,
}: CinematicSplashScreenProps) {
  const { light } = useAppearance();
  const { reducedMotion } = useReducedMotion();
  const experience = useExperienceMode();

  const [pointer, setPointer] = useState<PointerOffsetInput | null>(null);
  const [sceneReady, setSceneReady] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [exiting, setExiting] = useState(false);

  const coarsePointer = useMemo(() => isTouchDevice(), []);
  const allowWebgl =
    !isJsdomEnvironment() &&
    !reducedMotion &&
    !contextLost &&
    experience.webglAvailable &&
    experience.mode !== 'classic';

  const pointerRotation = useMemo(
    () =>
      clampSplashPointerOffset(pointer, {
        reducedMotion,
        isTouch: coarsePointer,
      }),
    [pointer, reducedMotion, coarsePointer],
  );

  useEffect(() => {
    if (!ready) return;

    if (reducedMotion || isJsdomEnvironment()) {
      onExited?.();
      return;
    }

    setExiting(true);
    const timer = window.setTimeout(() => {
      onExited?.();
    }, 250);

    return () => {
      window.clearTimeout(timer);
    };
  }, [ready, reducedMotion, onExited]);

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (reducedMotion || coarsePointer || event.pointerType === 'touch') {
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const normalizedX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const normalizedY = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    setPointer({ normalizedX, normalizedY });
  }

  function handlePointerLeave() {
    setPointer(null);
  }

  return (
    <div
      className={'ev-splash' + (exiting ? ' ev-splash--exiting' : '')}
      data-testid="evenity-splash-screen"
      data-theme={light ? 'light' : 'dark'}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      role="status"
      aria-live="polite"
      aria-label="Preparing Evenity"
    >
      <div className="ev-splash-stage">
        <div className="ev-splash-webgl-wrap">
          <div
            className="ev-splash-emblem-shell"
            style={{
              opacity: allowWebgl && sceneReady ? 0 : 1,
              transform: `perspective(600px) rotateX(${pointerRotation.rotateXDeg}deg) rotateY(${pointerRotation.rotateYDeg}deg)`,
            }}
            aria-hidden="true"
          >
            <EvenityTicketMark size={42} light={light} />
          </div>

          {allowWebgl ? (
            <Suspense fallback={null}>
              <LazySplashTicketScene
                light={light}
                pointerRotation={pointerRotation}
                reducedMotion={reducedMotion}
                exiting={exiting}
                onSceneReady={() => setSceneReady(true)}
                onContextLost={() => setContextLost(true)}
              />
            </Suspense>
          ) : null}
        </div>

        <div className="ev-splash-identity">
          <span className="ev-splash-wordmark">Evenity</span>
          <span className="ev-splash-tagline">Go Beyond. Go Live.</span>
        </div>

        <LoadingProgress
          message={message}
          progress={progress}
          stage={stage}
          light={light}
          announce={false}
        />
      </div>
    </div>
  );
}
