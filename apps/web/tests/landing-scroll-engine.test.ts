import { describe, expect, it, vi } from 'vitest';

import { BoundedFrameCache } from '../src/lib/landing/frameCache.ts';
import {
  FrameSequenceLoader,
  selectDisplayableFrame,
} from '../src/lib/landing/frameLoader.ts';
import {
  clampProgress,
  formatFrameFilename,
  frameFromLinearProgress,
  mapScrollToStoryState,
  resolveFrameUrl,
  scrollProgressForChapter,
} from '../src/lib/landing/scrollMapping.ts';
import {
  STORY_CHAPTERS,
  TOTAL_FRAME_COUNT,
  chapterForFrame,
  reducedMotionKeyframes,
} from '../src/lib/landing/storyChapters.ts';

describe('Evenity scroll story frame mapping and chapter configuration', () => {
  it('generates hyphenated 4-digit WebP filenames and respects Vite base paths', () => {
    expect(formatFrameFilename(1)).toBe('frame-0001.webp');
    expect(formatFrameFilename(42)).toBe('frame-0042.webp');
    expect(formatFrameFilename(240)).toBe('frame-0240.webp');
    expect(formatFrameFilename(0)).toBe('frame-0001.webp');
    expect(formatFrameFilename(999)).toBe('frame-0240.webp');

    expect(resolveFrameUrl(1)).toBe('/evenity-scroll/frames/frame-0001.webp');
    expect(resolveFrameUrl(240, { baseUrl: '/app/' })).toBe(
      '/app/evenity-scroll/frames/frame-0240.webp',
    );
    expect(resolveFrameUrl(120, { mobile: true, baseUrl: '/' })).toBe(
      '/evenity-scroll/frames-mobile/frame-0120.webp',
    );
  });

  it('clamps out-of-range progress and maps 0 -> frame 1 and 1 -> frame 240', () => {
    expect(clampProgress(-0.5)).toBe(0);
    expect(clampProgress(1.8)).toBe(1);
    expect(clampProgress(Number.NaN)).toBe(0);

    expect(frameFromLinearProgress(0)).toBe(1);
    expect(frameFromLinearProgress(1)).toBe(240);
    expect(frameFromLinearProgress(-2)).toBe(1);
    expect(frameFromLinearProgress(4)).toBe(240);

    expect(mapScrollToStoryState(0).frameNumber).toBe(1);
    expect(mapScrollToStoryState(1).frameNumber).toBe(TOTAL_FRAME_COUNT);
    expect(mapScrollToStoryState(-1).frameNumber).toBe(1);
    expect(mapScrollToStoryState(2).frameNumber).toBe(240);
  });

  it('maintains contiguous 1..240 chapter coverage and weighted scroll allocation summing to 1', () => {
    expect(STORY_CHAPTERS).toHaveLength(7);
    expect(STORY_CHAPTERS[0]?.startFrame).toBe(1);
    expect(STORY_CHAPTERS[6]?.endFrame).toBe(240);

    for (let i = 1; i < STORY_CHAPTERS.length; i += 1) {
      const prev = STORY_CHAPTERS[i - 1]!;
      const curr = STORY_CHAPTERS[i]!;
      expect(curr.startFrame).toBe(prev.endFrame + 1);
    }

    const weightSum = STORY_CHAPTERS.reduce(
      (sum, ch) => sum + ch.scrollWeight,
      0,
    );
    expect(weightSum).toBeCloseTo(1, 5);
  });

  it('maps forward and backward scroll deterministically and monotonically without backward jumps', () => {
    const samples = 500;
    const forwardFrames: number[] = [];

    for (let i = 0; i <= samples; i += 1) {
      const progress = i / samples;
      const state = mapScrollToStoryState(progress);
      forwardFrames.push(state.frameNumber);

      // Chapter metadata always matches the mapped frame range
      const expectedChapter = chapterForFrame(state.frameNumber);
      expect(state.chapter.id).toBe(expectedChapter.id);
      expect(state.frameNumber).toBeGreaterThanOrEqual(
        state.chapter.startFrame,
      );
      expect(state.frameNumber).toBeLessThanOrEqual(state.chapter.endFrame);
    }

    // Forward monotonicity
    for (let i = 1; i < forwardFrames.length; i += 1) {
      expect(forwardFrames[i]!).toBeGreaterThanOrEqual(forwardFrames[i - 1]!);
    }

    // Reverse symmetry: scrolling backward restores exact earlier frames
    for (let i = samples; i >= 0; i -= 1) {
      const progress = i / samples;
      expect(mapScrollToStoryState(progress).frameNumber).toBe(
        forwardFrames[i],
      );
    }
  });

  it('resolves chapter navigation jump targets inside each target chapter', () => {
    for (let index = 0; index < STORY_CHAPTERS.length; index += 1) {
      const chapter = STORY_CHAPTERS[index]!;
      const targetProgress = scrollProgressForChapter(chapter.id);
      const landed = mapScrollToStoryState(targetProgress);
      expect(landed.chapter.id).toBe(chapter.id);
      expect(landed.chapterIndex).toBe(index);
    }
  });

  it('provides representative static keyframes for reduced-motion mode', () => {
    const keyframes = reducedMotionKeyframes();
    expect(keyframes).toHaveLength(7);
    for (let i = 0; i < keyframes.length; i += 1) {
      const item = keyframes[i]!;
      const chapter = STORY_CHAPTERS[i]!;
      expect(item.chapterId).toBe(chapter.id);
      expect(item.frameNumber).toBeGreaterThanOrEqual(chapter.startFrame);
      expect(item.frameNumber).toBeLessThanOrEqual(chapter.endFrame);
    }
  });
});

describe('BoundedFrameCache and FrameSequenceLoader', () => {
  it('evicts least-recently-used decoded frames and closes evicted ImageBitmaps while protecting pinned frame', () => {
    const closed: number[] = [];
    const makeBitmap = (id: number) => ({
      id,
      width: 1920,
      height: 1080,
      close: () => closed.push(id),
    });

    const cache = new BoundedFrameCache<ReturnType<typeof makeBitmap>>(3);
    cache.set(1, makeBitmap(1));
    cache.set(2, makeBitmap(2));
    cache.set(3, makeBitmap(3));

    // Touch frame 1 so frame 2 becomes LRU
    expect(cache.get(1)?.id).toBe(1);

    // Protect frame 2 as currently displayed -> frame 3 should be evicted instead
    cache.set(4, makeBitmap(4), { protectedFrame: 2 });
    expect(cache.has(2)).toBe(true);
    expect(cache.has(3)).toBe(false);
    expect(closed).toEqual([3]);

    cache.clear();
    expect(cache.size).toBe(0);
    expect(closed.sort((a, b) => a - b)).toEqual([1, 2, 3, 4]);
  });

  it('deduplicates concurrent requests, enforces maxConcurrency, and recovers cleanly from missing frames', async () => {
    let activeCount = 0;
    let peakConcurrency = 0;
    const fetchedFrames: number[] = [];
    const resolvers = new Map<
      number,
      (frame: { width: number; height: number; close(): void }) => void
    >();

    const loader = new FrameSequenceLoader({
      cacheSize: 6,
      maxConcurrency: 2,
      decodeFrame: (frameNumber) => {
        fetchedFrames.push(frameNumber);
        activeCount += 1;
        peakConcurrency = Math.max(peakConcurrency, activeCount);
        return new Promise((resolve) => {
          resolvers.set(frameNumber, (val) => {
            activeCount -= 1;
            resolve(val);
          });
        });
      },
    });

    const p1a = loader.loadFrame(10);
    const p1b = loader.loadFrame(10);
    // Request deduplication
    expect(p1a).toBe(p1b);

    const p2 = loader.loadFrame(11);
    const p3 = loader.loadFrame(12);

    expect(peakConcurrency).toBe(2);
    expect(fetchedFrames).toEqual([10, 11]);

    // While frame 12 is still missing, missing-frame fallback retains frame 9 rather than blanking
    expect(
      selectDisplayableFrame({
        requestedFrame: 12,
        displayedFrame: 9,
        hasFrame: (n) => n === 9,
      }),
    ).toBe(9);

    resolvers.get(10)?.({ width: 1920, height: 1080, close: vi.fn() });
    await p1a;

    // Next queued request starts once slot opens
    await Promise.resolve();
    expect(fetchedFrames).toEqual([10, 11, 12]);
    expect(peakConcurrency).toBeLessThanOrEqual(2);

    resolvers.get(11)?.({ width: 1920, height: 1080, close: vi.fn() });
    resolvers.get(12)?.({ width: 1920, height: 1080, close: vi.fn() });
    await Promise.all([p2, p3]);

    expect(
      selectDisplayableFrame({
        requestedFrame: 12,
        displayedFrame: 9,
        hasFrame: (n) => loader.getCachedFrame(n) !== undefined,
      }),
    ).toBe(12);

    loader.dispose();
  });
});
