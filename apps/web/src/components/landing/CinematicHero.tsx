import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

import { ScrollIndicator } from './ScrollIndicator.tsx';

export function CinematicHero({
  visible,
  primaryDestination,
  onSeeHowItWorks,
  showScrollIndicator = true,
}: {
  readonly visible: boolean;
  readonly primaryDestination: string;
  readonly onSeeHowItWorks: () => void;
  readonly showScrollIndicator?: boolean | undefined;
}) {
  return (
    <div
      className={
        visible
          ? 'ev-hero-narrative ev-hero-narrative-active'
          : 'ev-hero-narrative ev-hero-narrative-recessed'
      }
    >
      <p className="ev-eyebrow">THE NEXT DIMENSION OF ENTERTAINMENT</p>
      <h1 className="ev-hero-title">
        Don’t just book it.{' '}
        <span className="ev-gold-accent">Experience it.</span>
      </h1>
      <p className="ev-hero-subtitle">Your seat. Your view. Your moment.</p>
      <p className="ev-hero-description">
        Discover extraordinary entertainment, step inside immersive 3D venues
        and find your perfect seat before you book.
      </p>
      <div className="ev-cta-group">
        <Link
          to={primaryDestination}
          className="ev-btn ev-btn-primary"
          tabIndex={visible ? 0 : -1}
        >
          Explore Events
          <ArrowRight size={17} aria-hidden="true" />
        </Link>
        <button
          type="button"
          className="ev-btn ev-btn-secondary"
          onClick={onSeeHowItWorks}
          tabIndex={visible ? 0 : -1}
        >
          See How It Works
        </button>
      </div>
      {showScrollIndicator && visible && (
        <ScrollIndicator onAdvance={onSeeHowItWorks} />
      )}
    </div>
  );
}
