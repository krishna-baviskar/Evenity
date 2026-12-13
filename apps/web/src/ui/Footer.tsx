import { Link, useLocation } from 'react-router-dom';

import { useAuth } from '../auth/session.tsx';
import { TmdbAttribution } from './TmdbAttribution.tsx';

export function Footer() {
  const { session } = useAuth();
  const { pathname } = useLocation();
  if (session?.user.role === 'ADMIN' && pathname.startsWith('/admin'))
    return null;
  return (
    <footer className="site-footer">
      <div className="shell footer-inner">
        <div>
          <Link to="/" className="wordmark">
            Evenity
          </Link>
          <p>Go Beyond. Go Live.</p>
        </div>
        <nav aria-label="Footer">
          <Link to="/events">Browse events</Link>
          {session ? (
            <Link to="/bookings">Ticket wallet</Link>
          ) : (
            <Link to="/login">Sign in</Link>
          )}
          <Link to="/privacy-policy">Privacy Policy</Link>
          <Link to="/terms-and-conditions">Terms &amp; Conditions</Link>
        </nav>
      </div>
      <div className="shell">
        <TmdbAttribution className="site-footer-attribution" />
      </div>
    </footer>
  );
}
