import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

import { resolveFrameUrl } from '../../lib/landing/scrollMapping.ts';

export function FinalCallToAction({
  isAuthenticated,
  primaryDestination,
}: {
  readonly isAuthenticated: boolean;
  readonly primaryDestination: string;
}) {
  return (
    <section
      className="ev-section ev-final-cta-section"
      aria-labelledby="ev-final-cta-heading"
    >
      <div className="ev-container">
        <div className="ev-final-cta-card">
          <div className="ev-final-cta-copy">
            <p className="ev-eyebrow">YOUR NEXT EXPERIENCE AWAITS</p>
            <h2 id="ev-final-cta-heading" className="ev-final-cta-title">
              Great moments begin{' '}
              <span className="ev-gold-accent">with the right seat.</span>
            </h2>
            <p className="ev-section-lead">
              Discover extraordinary entertainment, explore the venue and choose
              how you want to experience it.
            </p>

            <div className="ev-cta-group">
              <Link to={primaryDestination} className="ev-btn ev-btn-primary">
                Explore Events
                <ArrowRight size={17} aria-hidden="true" />
              </Link>

              {isAuthenticated ? (
                <Link to="/bookings" className="ev-btn ev-btn-secondary">
                  My Bookings
                </Link>
              ) : (
                <Link to="/register" className="ev-btn ev-btn-secondary">
                  Create Your Account
                </Link>
              )}
            </div>

            <div className="ev-closing-signoff">
              <span className="ev-closing-brand">EVENITY</span>
              <span className="ev-closing-sep" aria-hidden="true">
                ·
              </span>
              <span className="ev-closing-tagline">GO BEYOND. GO LIVE.</span>
            </div>
          </div>

          <div className="ev-final-cta-visual">
            <div className="ev-final-ticket-frame">
              <img
                src={`${resolveFrameUrl(240)}?v=4k`}
                alt="Digital reservation pass"
                loading="lazy"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
