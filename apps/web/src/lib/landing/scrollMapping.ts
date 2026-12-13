import {
  STORY_CHAPTERS,
  TOTAL_FRAME_COUNT,
  type StoryChapter,
} from './storyChapters.ts';

export function clampProgress(progress: number): number {
  if (!Number.isFinite(progress)) return 0;
  return Math.max(0, Math.min(1, progress));
}

export function frameFromLinearProgress(
  progress: number,
  frameCount: number = TOTAL_FRAME_COUNT,
): number {
  const safeProgress = clampProgress(progress);
  const safeCount = Math.max(1, Math.floor(frameCount));
  return 1 + Math.round(safeProgress * (safeCount - 1));
}

export function formatFrameFilename(
  frameNumber: number,
  frameCount: number = TOTAL_FRAME_COUNT,
): string {
  const safeCount = Math.max(1, Math.floor(frameCount));
  const clamped = Number.isFinite(frameNumber)
    ? Math.max(1, Math.min(safeCount, Math.round(frameNumber)))
    : 1;
  return `frame-${String(clamped).padStart(4, '0')}.webp`;
}

export function resolveFrameUrl(
  frameNumber: number,
  options?: {
    readonly mobile?: boolean | undefined;
    readonly baseUrl?: string | undefined;
  },
): string {
  const rawBase =
    options?.baseUrl ??
    (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL
      ? import.meta.env.BASE_URL
      : '/');
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  const folder = options?.mobile ? 'frames-mobile' : 'frames';
  return `${normalizedBase}evenity-scroll/${folder}/${formatFrameFilename(frameNumber)}`;
}

export function resolveLandingAssetUrl(
  relativePath: string,
  baseUrl?: string,
): string {
  const rawBase =
    baseUrl ??
    (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL
      ? import.meta.env.BASE_URL
      : '/');
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  const cleanRel = relativePath.startsWith('/')
    ? relativePath.slice(1)
    : relativePath;
  return `${normalizedBase}${cleanRel}`;
}

export interface ChapterSpan {
  readonly chapter: StoryChapter;
  readonly index: number;
  readonly startProgress: number;
  readonly endProgress: number;
}

export function computeChapterSpans(
  chapters: readonly StoryChapter[] = STORY_CHAPTERS,
): readonly ChapterSpan[] {
  const totalWeight =
    chapters.reduce((sum, ch) => sum + ch.scrollWeight, 0) || 1;
  let cursor = 0;
  return chapters.map((chapter, index) => {
    const startProgress = cursor;
    const span = chapter.scrollWeight / totalWeight;
    cursor = index === chapters.length - 1 ? 1 : cursor + span;
    return {
      chapter,
      index,
      startProgress,
      endProgress: cursor,
    };
  });
}

export interface StoryScrollState {
  readonly progress: number;
  readonly frameNumber: number;
  readonly chapter: StoryChapter;
  readonly chapterIndex: number;
  readonly chapterProgress: number;
  readonly isHeroIntro: boolean;
}

export function mapScrollToStoryState(
  rawProgress: number,
  chapters: readonly StoryChapter[] = STORY_CHAPTERS,
): StoryScrollState {
  const progress = clampProgress(rawProgress);
  const spans = computeChapterSpans(chapters);

  let matched = spans[spans.length - 1]!;
  for (const span of spans) {
    if (progress < span.endProgress || span.index === spans.length - 1) {
      matched = span;
      break;
    }
  }

  const spanWidth = Math.max(1e-6, matched.endProgress - matched.startProgress);
  const chapterProgress = clampProgress(
    (progress - matched.startProgress) / spanWidth,
  );

  const { startFrame, endFrame, dwellRatio = 0 } = matched.chapter;
  const safeDwell = Math.max(0, Math.min(0.45, dwellRatio));
  const rampWindow = Math.max(0.1, 1 - safeDwell);
  const frameProgress =
    chapterProgress >= rampWindow
      ? 1
      : clampProgress(chapterProgress / rampWindow);

  const frameSpan = Math.max(0, endFrame - startFrame);
  const frameNumber =
    progress <= 0
      ? 1
      : progress >= 1
        ? chapters[chapters.length - 1]!.endFrame
        : startFrame + Math.round(frameProgress * frameSpan);

  return {
    progress,
    frameNumber,
    chapter: matched.chapter,
    chapterIndex: matched.index,
    chapterProgress,
    isHeroIntro: progress <= 0.008,
  };
}

export function scrollProgressForChapter(
  chapterIdOrIndex: string | number,
  chapters: readonly StoryChapter[] = STORY_CHAPTERS,
): number {
  const spans = computeChapterSpans(chapters);
  const target =
    typeof chapterIdOrIndex === 'number'
      ? spans[Math.max(0, Math.min(spans.length - 1, chapterIdOrIndex))]
      : spans.find((span) => span.chapter.id === chapterIdOrIndex);

  if (!target) return 0;
  if (target.index === 0) return 0.055;
  // Land slightly inside the chapter so the chapter transition has settled cleanly
  return clampProgress(
    target.startProgress + (target.endProgress - target.startProgress) * 0.24,
  );
}
