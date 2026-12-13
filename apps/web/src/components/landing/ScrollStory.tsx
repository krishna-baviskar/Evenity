import { Check, Sparkles } from 'lucide-react';

import { useFrameSequence } from '../../hooks/useFrameSequence.ts';
import type { MotionOverride } from '../../hooks/useReducedMotion.ts';
import { useScrollStory } from '../../hooks/useScrollStory.ts';
import { resolveFrameUrl } from '../../lib/landing/scrollMapping.ts';
import {
  STORY_CHAPTERS,
  reducedMotionKeyframes,
} from '../../lib/landing/storyChapters.ts';
import { ChapterOverlay } from './ChapterOverlay.tsx';
import {
  ChapterProgressRail,
  StoryFooterControls,
} from './ChapterProgress.tsx';
import { CinematicHero } from './CinematicHero.tsx';
import { FrameSequenceCanvas } from './FrameSequenceCanvas.tsx';

export function ScrollStory({
  reducedMotion,
  onChangeMotion,
  isAuthenticated,
  primaryDestination,
}: {
  readonly reducedMotion: boolean;
  readonly onChangeMotion: (mode: MotionOverride) => void;
  readonly isAuthenticated: boolean;
  readonly primaryDestination: string;
}) {
  const frameController = useFrameSequence({
    enabled: !reducedMotion,
  });

  const story = useScrollStory({
    enabled: !reducedMotion,
    onFrameChange: frameController.requestFrame,
  });

  if (reducedMotion) {
    const keyframes = reducedMotionKeyframes(STORY_CHAPTERS);
    return (
      <section
        id="experience"
        className="ev-story-reduced"
        aria-label="The Evenity Experience overview"
      >
        <div className="ev-container ev-reduced-hero-grid">
          <CinematicHero
            visible={true}
            primaryDestination={primaryDestination}
            onSeeHowItWorks={() => {
              document
                .getElementById('how-it-works')
                ?.scrollIntoView({ behavior: 'auto' });
            }}
            showScrollIndicator={false}
          />

          <div className="ev-reduced-poster-wrap">
            <div className="ev-canvas-frame">
              <img
                src={`${resolveFrameUrl(1)}?v=4k`}
                alt="Illustrative preview of Evenity event discovery interface"
                className="ev-reduced-keyframe-img"
                loading="eager"
              />
              <div className="ev-canvas-top-meta">
                <span className="ev-preview-pill">
                  Product Preview · Static Mode
                </span>
              </div>
            </div>
            <div className="ev-reduced-motion-banner">
              <span>Reduced-motion mode active · Pinned scroll disabled</span>
              <button
                type="button"
                className="ev-link-btn"
                onClick={() => onChangeMotion('animate')}
              >
                <Sparkles size={14} aria-hidden="true" />
                Enable scroll animation
              </button>
            </div>
          </div>
        </div>

        <div id="how-it-works" className="ev-container ev-reduced-chapters">
          <header className="ev-section-header">
            <p className="ev-eyebrow">HOW EVENITY WORKS</p>
            <h2 className="ev-section-title">
              Seven moments from discovery to showtime.
            </h2>
          </header>

          <div className="ev-reduced-chapter-list">
            {keyframes.map(({ chapter, frameNumber }) => (
              <article
                key={chapter.id}
                className="ev-reduced-chapter-card"
                data-chapter-id={chapter.id}
              >
                <div className="ev-reduced-chapter-media">
                  <img
                    src={`${resolveFrameUrl(frameNumber)}?v=4k`}
                    alt={`Illustrative preview for ${chapter.eyebrow}: ${chapter.shortLabel}`}
                    loading="lazy"
                  />
                  {chapter.status === 'preview' && chapter.statusLabel && (
                    <span className="ev-preview-pill ev-preview-pill-highlight ev-reduced-badge">
                      {chapter.statusLabel}
                    </span>
                  )}
                </div>
                <div className="ev-reduced-chapter-copy">
                  <span className="ev-chapter-eyebrow">{chapter.eyebrow}</span>
                  <h3>{chapter.heading.replace(/\n/g, ' ')}</h3>
                  <p>{chapter.description}</p>
                  <ul className="ev-chapter-features">
                    {chapter.features.map((f) => (
                      <li key={f}>
                        <Check size={14} aria-hidden="true" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="ev-chapter-note">{chapter.supportingNote}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      id="experience"
      ref={story.sectionRef}
      className="ev-story-track"
      aria-label="The Evenity Experience interactive product tour"
    >
      <div id="how-it-works" className="ev-story-anchor" aria-hidden="true" />
      <div
        ref={story.stageRef}
        className="ev-story-stage"
        data-story-chapter={story.activeState.chapter.id}
      >
        <div className="ev-story-progress-line" aria-hidden="true">
          <div ref={story.progressFillRef} className="ev-story-progress-fill" />
        </div>

        <div className="ev-story-stage-inner">
          <div className="ev-story-editorial-col">
            <div className="ev-story-narrative-stack">
              <CinematicHero
                visible={story.activeState.isHeroIntro}
                primaryDestination={primaryDestination}
                onSeeHowItWorks={() => story.scrollToChapter('discover')}
              />
              <ChapterOverlay
                chapter={story.activeState.chapter}
                visible={!story.activeState.isHeroIntro}
                isAuthenticated={isAuthenticated}
                primaryDestination={primaryDestination}
              />
            </div>

            <StoryFooterControls
              chapters={STORY_CHAPTERS}
              activeIndex={story.activeState.chapterIndex}
              onSkipTour={() => story.skipTour('#upcoming-events')}
            />
          </div>

          <div className="ev-story-visual-col">
            <FrameSequenceCanvas
              canvasRef={frameController.canvasRef}
              stageViewportRef={frameController.stageViewportRef}
              hasDrawnFirstFrame={frameController.hasDrawnFirstFrame}
              activeChapter={story.activeState.chapter}
              isHeroVideoActive={story.activeState.isHeroIntro}
            />
          </div>

          <ChapterProgressRail
            chapters={STORY_CHAPTERS}
            activeIndex={story.activeState.chapterIndex}
            onSelectChapter={(id) => story.scrollToChapter(id)}
          />
        </div>
      </div>
    </section>
  );
}
