import { Ticket } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

import { useAuth } from '../../auth/session.tsx';
import { TmdbAttribution } from '../../ui/TmdbAttribution.tsx';

export function LandingFooter() {
  const { session } = useAuth();
  const { pathname } = useLocation();
  const year = new Date().getFullYear();
  const isAdmin = session?.user.role === 'ADMIN';
  const anchor = (id: string) => (pathname === '/' ? id : `/${id}`);

  return (
    <footer className="ev-landing-footer">
      <div className="ev-container ev-footer-grid">
        <div className="ev-footer-brand-col">
          <Link to="/" className="ev-brand-link">
            <span className="ev-brand-icon" aria-hidden="true">
              <Ticket size={18} />
            </span>
            <span className="ev-brand-wordmark">Evenity</span>
          </Link>
          <p className="ev-footer-desc">
            Experience entertainment from a new perspective.
          </p>
          <p className="ev-footer-tagline">Go Beyond. Go Live.</p>
        </div>

        <nav className="ev-footer-col" aria-label="Product">
          <h2 className="ev-footer-heading">Product</h2>
          <ul>
            <li>
              <a href={anchor('#experience')}>Experience</a>
            </li>
            <li>
              <a href={anchor('#features')}>Features</a>
            </li>
            <li>
              <Link to={isAdmin ? '/admin' : '/events'}>Explore Events</Link>
            </li>
            <li>
              <a href={anchor('#how-it-works')}>How It Works</a>
            </li>
          </ul>
        </nav>

        <nav className="ev-footer-col" aria-label="Account">
          <h2 className="ev-footer-heading">Account</h2>
          <ul>
            {session ? (
              <>
                <li>
                  <Link to="/events">Events</Link>
                </li>
                <li>
                  <Link to="/bookings">My Bookings</Link>
                </li>
                {isAdmin && (
                  <li>
                    <Link to="/admin">Command Centre</Link>
                  </li>
                )}
              </>
            ) : (
              <>
                <li>
                  <Link to="/login">Sign In</Link>
                </li>
                <li>
                  <Link to="/register">Create Account</Link>
                </li>
              </>
            )}
          </ul>
        </nav>

        <nav className="ev-footer-col" aria-label="Platform & Support">
          <h2 className="ev-footer-heading">Platform</h2>
          <ul>
            <li>
              <a href={anchor('#upcoming-events')}>Published Events</a>
            </li>
            <li>
              <a href={anchor('#reliability')}>Engineering &amp; Reliability</a>
            </li>
            <li>
              <a href={anchor('#faq')}>FAQ</a>
            </li>
            <li>
              <Link to="/privacy-policy">Privacy Policy</Link>
            </li>
            <li>
              <Link to="/terms-and-conditions">Terms &amp; Conditions</Link>
            </li>
          </ul>
        </nav>
      </div>

      <div className="ev-container ev-footer-bottom">
        <span>
          © {year} Evenity · Interactive event discovery &amp; venue reservation
          platform.
        </span>
        <span>Experience it before you book it.</span>
      </div>

      <div className="ev-container">
        <TmdbAttribution className="ev-footer-attribution" />
      </div>
    </footer>
  );
}
