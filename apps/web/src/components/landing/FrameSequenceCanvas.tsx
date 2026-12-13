import { useEffect, useRef } from 'react';

import {
  resolveFrameUrl,
  resolveLandingAssetUrl,
} from '../../lib/landing/scrollMapping.ts';
import type { StoryChapter } from '../../lib/landing/storyChapters.ts';

export function FrameSequenceCanvas({
  canvasRef,
  stageViewportRef,
  hasDrawnFirstFrame,
  activeChapter,
  isHeroVideoActive,
}: {
  readonly canvasRef: React.RefObject<HTMLCanvasElement | null>;
  readonly stageViewportRef: React.RefObject<HTMLDivElement | null>;
  readonly hasDrawnFirstFrame: boolean;
  readonly activeChapter: StoryChapter;
  readonly isHeroVideoActive: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const posterUrl = `${resolveFrameUrl(1)}?v=4k`;
  const videoUrl = resolveLandingAssetUrl('evenity-scroll/evenity-4k.mp4?v=4k');
  const badgeLabel = isHeroVideoActive
    ? '4K Product Film · Scroll to Scrub Frame-by-Frame'
    : activeChapter.status === 'preview' && activeChapter.statusLabel
      ? activeChapter.statusLabel
      : 'Product Preview';

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (
      typeof navigator !== 'undefined' &&
      /jsdom/i.test(navigator.userAgent)
    ) {
      return;
    }
    try {
      if (isHeroVideoActive) {
        const playPromise = video.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            /* Autoplay blocked or unsupported */
          });
        }
      } else {
        video.pause();
      }
    } catch {
      /* Ignore media playback errors in headless environments */
    }
  }, [isHeroVideoActive]);

  return (
    <div ref={stageViewportRef} className="ev-canvas-shell">
      <div className="ev-canvas-frame">
        <img
          src={posterUrl}
          alt=""
          aria-hidden="true"
          fetchPriority="high"
          decoding="sync"
          className={
            hasDrawnFirstFrame || isHeroVideoActive
              ? 'ev-canvas-poster ev-canvas-poster-hidden'
              : 'ev-canvas-poster'
          }
        />
        <canvas
          ref={canvasRef}
          width={1920}
          height={1080}
          className="ev-sequence-canvas"
          data-testid="evenity-scroll-canvas"
          data-active-frame="1"
          data-requested-frame="1"
          aria-hidden="true"
        />
        <video
          ref={videoRef}
          src={videoUrl}
          poster={posterUrl}
          muted
          loop
          playsInline
          autoPlay
          preload="metadata"
          data-testid="evenity-hero-video"
          aria-hidden="true"
          className={
            isHeroVideoActive
              ? 'ev-hero-video ev-hero-video-active'
              : 'ev-hero-video ev-hero-video-hidden'
          }
        />
        <div className="ev-canvas-vignette" aria-hidden="true" />
        <div className="ev-canvas-top-meta">
          <span
            className={
              activeChapter.status === 'preview' && !isHeroVideoActive
                ? 'ev-preview-pill ev-preview-pill-highlight'
                : 'ev-preview-pill'
            }
          >
            {badgeLabel}
          </span>
          <span className="ev-canvas-chapter-tag">
            {isHeroVideoActive ? 'LIVE PREVIEW' : activeChapter.eyebrow}
          </span>
        </div>
      </div>
    </div>
  );
}
