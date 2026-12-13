import type { StoryChapter } from '../../lib/landing/storyChapters.ts';

export function ChapterProgressRail({
  chapters,
  activeIndex,
  onSelectChapter,
}: {
  readonly chapters: readonly StoryChapter[];
  readonly activeIndex: number;
  readonly onSelectChapter: (chapterId: string) => void;
}) {
  return (
    <nav className="ev-chapter-rail" aria-label="Product story chapters">
      <ol className="ev-chapter-rail-list">
        {chapters.map((chapter, index) => {
          const active = index === activeIndex;
          return (
            <li key={chapter.id}>
              <button
                type="button"
                className={
                  active
                    ? 'ev-rail-marker ev-rail-marker-active'
                    : 'ev-rail-marker'
                }
                aria-current={active ? 'step' : undefined}
                aria-label={`Chapter ${chapter.number}: ${chapter.shortLabel}`}
                onClick={() => onSelectChapter(chapter.id)}
              >
                <span className="ev-rail-number">{chapter.number}</span>
                <span className="ev-rail-tooltip">{chapter.shortLabel}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function StoryFooterControls({
  chapters,
  activeIndex,
  onSkipTour,
}: {
  readonly chapters: readonly StoryChapter[];
  readonly activeIndex: number;
  readonly onSkipTour: () => void;
}) {
  const current = chapters[activeIndex] ?? chapters[0]!;

  return (
    <div className="ev-story-footer-bar">
      <div className="ev-mobile-chapter-strip" aria-label="Chapter progress">
        <span className="ev-chapter-counter">
          {current.number} / 0{chapters.length}
        </span>
        <span className="ev-mobile-chapter-name">{current.shortLabel}</span>
      </div>

      <button type="button" className="ev-skip-tour-btn" onClick={onSkipTour}>
        Skip product tour
      </button>
    </div>
  );
}
