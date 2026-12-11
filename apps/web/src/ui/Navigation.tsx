import { Link, NavLink, useNavigate } from 'react-router-dom';

import { useAuth } from '../auth/session.tsx';
import { Button } from './forms.tsx';

export function Navigation() {
  const { session, signOut } = useAuth();
  const navigate = useNavigate();
  return (
    <header className="site-header">
      <nav className="shell nav" aria-label="Main navigation">
        <Link className="wordmark" to="/">
          Evenity
        </Link>
        <div className="nav-links">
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
              <NavLink to="/login">Sign in</NavLink>
              <NavLink to="/register">Create account</NavLink>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
