import { Ticket } from 'lucide-react';
import { Link, NavLink, useNavigate } from 'react-router-dom';

import { useAuth } from '../auth/session.tsx';
import { ExperienceModeSwitch } from '../spatial/experience-mode.tsx';
import { Button } from './forms.tsx';

export function Navigation() {
  const { session, signOut } = useAuth();
  const navigate = useNavigate();
  return (
    <header className="site-header">
      <nav className="shell nav" aria-label="Main navigation">
        <Link className="wordmark" to="/">
          <span className="brand-mark" aria-hidden="true">
            <Ticket size={21} />
          </span>{' '}
          Evenity
        </Link>
        <div className="nav-links">
          <ExperienceModeSwitch compact />
          {session ? (
            <>
              <NavLink to="/events">Events</NavLink>
              <NavLink to="/bookings">My Bookings</NavLink>
              {session.user.role === 'ADMIN' && (
                <NavLink to="/admin">Command centre</NavLink>
              )}
              <span className="account-name">{session.user.name}</span>
              <Button
                className="button-secondary"
                onClick={() => {
                  signOut();
                  navigate('/login', { replace: true });
                }}
              >
                Sign out
              </Button>
            </>
          ) : (
            <>
              <NavLink to="/events" className="guest-discovery">
                Events
              </NavLink>
              <NavLink to="/login">Sign in</NavLink>
              <NavLink
                to="/register"
                className="button button-secondary button-small"
              >
                Create account
              </NavLink>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
