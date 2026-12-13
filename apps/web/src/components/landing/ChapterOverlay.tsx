import { ArrowRight, Check } from 'lucide-react';
import { Link } from 'react-router-dom';

import type { StoryChapter } from '../../lib/landing/storyChapters.ts';

export function ChapterOverlay({
  chapter,
  visible,
  isAuthenticated,
  primaryDestination,
}: {
  readonly chapter: StoryChapter;
  readonly visible: boolean;
  readonly isAuthenticated: boolean;
  readonly primaryDestination: string;
}) {
  const headingLines = chapter.heading.split('\n');

  return (
    <div
      key={chapter.id}
      className={
        visible
          ? 'ev-chapter-overlay ev-chapter-overlay-active'
          : 'ev-chapter-overlay ev-chapter-overlay-hidden'
      }
      data-overlay-position={chapter.overlayPosition}
      data-chapter-id={chapter.id}
      aria-hidden={!visible}
    >
      <div className="ev-chapter-header-row">
        <span className="ev-chapter-eyebrow">{chapter.eyebrow}</span>
      </div>

      <h2 className="ev-chapter-heading">
        {headingLines.map((line, idx) => (
          <span key={line} className="ev-heading-line">
            {idx === headingLines.length - 1 && headingLines.length > 1 ? (
              <span className="ev-gold-accent">{line}</span>
            ) : (
              line
            )}
          </span>
        ))}
      </h2>

      <p className="ev-chapter-description">{chapter.description}</p>

      <ul className="ev-chapter-features" aria-label="Chapter capabilities">
        {chapter.features.map((feature) => (
          <li key={feature}>
            <Check size={14} aria-hidden="true" />
            <span>{feature}</span>
          </li>
        ))}
      </ul>

      <p className="ev-chapter-note">{chapter.supportingNote}</p>

      {(chapter.primaryCta || chapter.secondaryCta) && (
        <div className="ev-cta-group ev-chapter-actions">
          {chapter.primaryCta &&
            (chapter.primaryCta.to ? (
              <Link
                to={
                  chapter.primaryCta.to === '/events'
                    ? primaryDestination
                    : chapter.primaryCta.to
                }
                className="ev-btn ev-btn-primary ev-btn-compact"
                tabIndex={visible ? 0 : -1}
              >
                {chapter.primaryCta.label}
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            ) : chapter.primaryCta.href ? (
              <a
                href={chapter.primaryCta.href}
                className="ev-btn ev-btn-secondary ev-btn-compact"
                tabIndex={visible ? 0 : -1}
              >
                {chapter.primaryCta.label}
              </a>
            ) : null)}

          {chapter.secondaryCta?.to && !isAuthenticated && (
            <Link
              to={chapter.secondaryCta.to}
              className="ev-btn ev-btn-secondary ev-btn-compact"
              tabIndex={visible ? 0 : -1}
            >
              {chapter.secondaryCta.label}
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
