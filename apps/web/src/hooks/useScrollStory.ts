import { useCallback, useEffect, useRef, useState } from 'react';

import {
  clampProgress,
  mapScrollToStoryState,
  scrollProgressForChapter,
  type StoryScrollState,
} from '../lib/landing/scrollMapping.ts';
import { STORY_CHAPTERS } from '../lib/landing/storyChapters.ts';

export interface ScrollStoryBinding {
  readonly sectionRef: React.RefObject<HTMLElement | null>;
  readonly stageRef: React.RefObject<HTMLDivElement | null>;
  readonly progressFillRef: React.RefObject<HTMLDivElement | null>;
  readonly activeState: StoryScrollState;
  readonly scrollToChapter: (chapterIdOrIndex: string | number) => void;
  readonly skipTour: (afterSectionSelector?: string) => void;
}

function isJsdomEnvironment(): boolean {
  return typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);
}

export function useScrollStory(options: {
  readonly enabled: boolean;
  readonly onFrameChange: (frameNumber: number, direction: 1 | -1) => void;
}): ScrollStoryBinding {
  const { enabled, onFrameChange } = options;
  const sectionRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const progressFillRef = useRef<HTMLDivElement | null>(null);

  const [activeState, setActiveState] = useState<StoryScrollState>(() =>
    mapScrollToStoryState(0, STORY_CHAPTERS),
  );

  const lastProgressRef = useRef<number>(0);
  const lastChapterIndexRef = useRef<number>(0);
  const lastHeroIntroRef = useRef<boolean>(true);
  const onFrameChangeRef = useRef(onFrameChange);
  onFrameChangeRef.current = onFrameChange;

  const applyProgress = useCallback((rawProgress: number) => {
    const progress = clampProgress(rawProgress);
    const delta = progress - lastProgressRef.current;
    const direction: 1 | -1 = delta < -0.0001 ? -1 : 1;
    lastProgressRef.current = progress;

    const next = mapScrollToStoryState(progress, STORY_CHAPTERS);

    if (progressFillRef.current) {
      progressFillRef.current.style.transform = `scaleX(${progress.toFixed(4)})`;
    }
    if (stageRef.current) {
      stageRef.current.style.setProperty(
        '--story-progress',
        progress.toFixed(4),
      );
      stageRef.current.style.setProperty(
        '--chapter-progress',
        next.chapterProgress.toFixed(4),
      );
      stageRef.current.dataset.storyChapter = next.chapter.id;
    }

    onFrameChangeRef.current(next.frameNumber, direction);

    if (
      next.chapterIndex !== lastChapterIndexRef.current ||
      next.isHeroIntro !== lastHeroIntroRef.current
    ) {
      lastChapterIndexRef.current = next.chapterIndex;
      lastHeroIntroRef.current = next.isHeroIntro;
      setActiveState(next);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const section = sectionRef.current;
    if (!section) return;

    let cancelled = false;
    let revertGsap: (() => void) | undefined;

    const computeFromGeometry = () => {
      const rect = section.getBoundingClientRect();
      const viewportHeight = window.innerHeight || 1;
      const scrollable = Math.max(1, rect.height - viewportHeight);
      const raw = -rect.top / scrollable;
      applyProgress(raw);
    };

    computeFromGeometry();
    window.addEventListener('scroll', computeFromGeometry, { passive: true });
    window.addEventListener('resize', computeFromGeometry, { passive: true });

    if (!isJsdomEnvironment()) {
      void Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(
        ([{ default: gsap }, { ScrollTrigger }]) => {
          if (cancelled) return;
          gsap.registerPlugin(ScrollTrigger);
          const ctx = gsap.context(() => {
            ScrollTrigger.create({
              trigger: section,
              start: 'top top',
              end: 'bottom bottom',
              scrub: true,
              invalidateOnRefresh: true,
              onUpdate: (self) => {
                applyProgress(self.progress);
              },
              onRefresh: (self) => {
                applyProgress(self.progress);
              },
            });
          }, section);
          revertGsap = () => ctx.revert();
        },
      );
    }

    return () => {
      cancelled = true;
      window.removeEventListener('scroll', computeFromGeometry);
      window.removeEventListener('resize', computeFromGeometry);
      revertGsap?.();
    };
  }, [applyProgress, enabled]);

  const scrollToChapter = useCallback((chapterIdOrIndex: string | number) => {
    const section = sectionRef.current;
    if (!section) return;

    const targetProgress = scrollProgressForChapter(
      chapterIdOrIndex,
      STORY_CHAPTERS,
    );
    const rect = section.getBoundingClientRect();
    const sectionTop = window.scrollY + rect.top;
    const scrollable = Math.max(0, rect.height - window.innerHeight);
    const destinationY = Math.round(sectionTop + targetProgress * scrollable);

    window.scrollTo({
      top: destinationY,
      behavior: 'smooth',
    });
  }, []);

  const skipTour = useCallback(
    (afterSectionSelector = '#categories-section') => {
      const nextEl = document.querySelector<HTMLElement>(afterSectionSelector);
      if (nextEl) {
        const y = window.scrollY + nextEl.getBoundingClientRect().top - 72;
        window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
        nextEl.focus({ preventScroll: true });
        return;
      }
      const section = sectionRef.current;
      if (section) {
        const rect = section.getBoundingClientRect();
        window.scrollTo({
          top: Math.round(window.scrollY + rect.bottom - 64),
          behavior: 'smooth',
        });
      }
    },
    [],
  );

  return {
    sectionRef,
    stageRef,
    progressFillRef,
    activeState,
    scrollToChapter,
    skipTour,
  };
}
