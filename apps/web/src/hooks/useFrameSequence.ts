import { useCallback, useEffect, useRef, useState } from 'react';

import {
  drawDecodedFrameToCanvas,
  syncCanvasBackingStore,
} from '../lib/landing/canvasRenderer.ts';
import {
  FrameSequenceLoader,
  createBrowserFrameDecoder,
  selectDisplayableFrame,
} from '../lib/landing/frameLoader.ts';
import { STORY_CHAPTERS } from '../lib/landing/storyChapters.ts';

export interface FrameSequenceController {
  readonly canvasRef: React.RefObject<HTMLCanvasElement | null>;
  readonly stageViewportRef: React.RefObject<HTMLDivElement | null>;
  readonly hasDrawnFirstFrame: boolean;
  readonly requestFrame: (frameNumber: number, direction: 1 | -1) => void;
}

function detectMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth <= 768;
}

function isJsdomEnvironment(): boolean {
  return typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);
}

export function useFrameSequence(options: {
  readonly enabled: boolean;
}): FrameSequenceController {
  const { enabled } = options;
  const activeEnabled = enabled && !isJsdomEnvironment();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageViewportRef = useRef<HTMLDivElement | null>(null);
  const [hasDrawnFirstFrame, setHasDrawnFirstFrame] = useState(false);

  const requestedFrameRef = useRef<number>(1);
  const displayedFrameRef = useRef<number | null>(null);
  const directionRef = useRef<1 | -1>(1);
  const isVisibleRef = useRef<boolean>(true);
  const rafIdRef = useRef<number | null>(null);
  const needsResizeRef = useRef<boolean>(true);
  const cssSizeRef = useRef<{ width: number; height: number }>({
    width: 1280,
    height: 720,
  });
  const loaderRef = useRef<FrameSequenceLoader | null>(null);
  const firstFrameMarkedRef = useRef<boolean>(false);

  const renderNow = useCallback(() => {
    rafIdRef.current = null;
    if (!activeEnabled || !isVisibleRef.current) return;

    const canvas = canvasRef.current;
    const loader = loaderRef.current;
    if (!canvas || !loader) return;

    const mobile = detectMobileViewport();
    if (needsResizeRef.current) {
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        cssSizeRef.current = { width: rect.width, height: rect.height };
      }
      syncCanvasBackingStore(
        canvas,
        cssSizeRef.current.width,
        cssSizeRef.current.height,
        mobile ? 1.5 : 2,
      );
      needsResizeRef.current = false;
    }

    const requested = requestedFrameRef.current;
    canvas.dataset.requestedFrame = String(requested);

    const frameToDraw = selectDisplayableFrame({
      requestedFrame: requested,
      displayedFrame: displayedFrameRef.current,
      hasFrame: (n) => loader.hasCachedFrame(n),
    });

    if (frameToDraw === null) return;

    if (
      frameToDraw === displayedFrameRef.current &&
      canvas.dataset.activeFrame === String(frameToDraw) &&
      !needsResizeRef.current
    ) {
      return;
    }

    const decoded = loader.getCachedFrame(frameToDraw);
    if (!decoded) return;

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const drawn = drawDecodedFrameToCanvas(ctx, canvas, decoded, 'contain');
    if (drawn) {
      displayedFrameRef.current = frameToDraw;
      loader.setProtectedFrame(frameToDraw);
      canvas.dataset.activeFrame = String(frameToDraw);
      if (!firstFrameMarkedRef.current) {
        firstFrameMarkedRef.current = true;
        setHasDrawnFirstFrame(true);
      }
    }
  }, [activeEnabled]);

  const scheduleRender = useCallback(() => {
    if (!activeEnabled || !isVisibleRef.current) return;
    if (rafIdRef.current !== null) return;
    rafIdRef.current = window.requestAnimationFrame(renderNow);
  }, [activeEnabled, renderNow]);

  const requestFrame = useCallback(
    (frameNumber: number, direction: 1 | -1) => {
      const clamped = Math.max(1, Math.min(240, Math.round(frameNumber)));
      directionRef.current = direction;
      const changed = requestedFrameRef.current !== clamped;
      requestedFrameRef.current = clamped;

      const canvas = canvasRef.current;
      if (canvas) {
        canvas.dataset.requestedFrame = String(clamped);
      }

      const loader = loaderRef.current;
      if (loader && isVisibleRef.current) {
        loader.requestWindow({
          targetFrame: clamped,
          direction,
        });
      }

      if (changed || displayedFrameRef.current !== clamped) {
        scheduleRender();
      }
    },
    [scheduleRender],
  );

  useEffect(() => {
    if (!activeEnabled) return;

    const mobile = detectMobileViewport();
    const loader = new FrameSequenceLoader({
      cacheSize: mobile ? 6 : 12,
      maxConcurrency: mobile ? 3 : 4,
      decodeFrame: createBrowserFrameDecoder({ mobile }),
      onFrameAvailable: (loadedFrame) => {
        if (
          loadedFrame === requestedFrameRef.current ||
          displayedFrameRef.current === null
        ) {
          scheduleRender();
        }
      },
    });
    loaderRef.current = loader;
    needsResizeRef.current = true;

    // Load Frame 1 with top priority, followed by small initial window & chapter 2 entry keyframe
    void loader.loadFrame(1, -20).then(() => {
      scheduleRender();
    });
    loader.requestWindow({
      targetFrame: requestedFrameRef.current,
      direction: 1,
      windowRadius: mobile ? 3 : 5,
    });
    if (!mobile && STORY_CHAPTERS[1]) {
      void loader.loadFrame(STORY_CHAPTERS[1].startFrame, 25);
    }

    const canvas = canvasRef.current;
    const stageEl = stageViewportRef.current ?? canvas;

    let resizeObserver: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined' && canvas) {
      resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (
          entry &&
          entry.contentRect.width > 0 &&
          entry.contentRect.height > 0
        ) {
          cssSizeRef.current = {
            width: entry.contentRect.width,
            height: entry.contentRect.height,
          };
          needsResizeRef.current = true;
          // Force immediate redraw of displayed frame at new dimensions
          if (canvas.dataset.activeFrame) {
            delete canvas.dataset.activeFrame;
          }
          scheduleRender();
        }
      });
      resizeObserver.observe(canvas);
    }

    let intersectionObserver: IntersectionObserver | undefined;
    if (typeof IntersectionObserver !== 'undefined' && stageEl) {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          const visible = entry.isIntersecting;
          isVisibleRef.current = visible;
          if (!visible) {
            if (rafIdRef.current !== null) {
              window.cancelAnimationFrame(rafIdRef.current);
              rafIdRef.current = null;
            }
            loader.pauseAndTrim(displayedFrameRef.current ?? 1);
          } else {
            needsResizeRef.current = true;
            loader.requestWindow({
              targetFrame: requestedFrameRef.current,
              direction: directionRef.current,
            });
            scheduleRender();
          }
        },
        { rootMargin: '400px 0px 400px 0px' },
      );
      intersectionObserver.observe(stageEl);
    }

    return () => {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      loader.dispose();
      loaderRef.current = null;
      displayedFrameRef.current = null;
      firstFrameMarkedRef.current = false;
    };
  }, [activeEnabled, scheduleRender]);

  return {
    canvasRef,
    stageViewportRef,
    hasDrawnFirstFrame,
    requestFrame,
  };
}
