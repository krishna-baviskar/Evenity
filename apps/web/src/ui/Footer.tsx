import { Link } from 'react-router-dom';

import { useAuth } from '../auth/session.tsx';

export function Footer() {
  const { session } = useAuth();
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
        </nav>
      </div>
    </footer>
  );
}
