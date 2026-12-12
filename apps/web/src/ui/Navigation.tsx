import { Moon, Sun, Ticket } from 'lucide-react';
import {
  Link,
  matchPath,
  NavLink,
  useLocation,
  useNavigate,
} from 'react-router-dom';

import { useAuth } from '../auth/session.tsx';
import { Button } from './forms.tsx';
import { useAppearance } from './Appearance.tsx';
import { CustomerNavigation } from './CustomerNavigation.tsx';

export function Navigation() {
  const { session, signOut } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const appearance = useAppearance();
  const checkout =
    matchPath('/book/:eventId?', pathname) ??
    matchPath('/events/:eventId', pathname);
  const adminWorkspace = session?.user.role === 'ADMIN';
  const tab = adminWorkspace
    ? 'admin'
    : checkout
      ? 'booking'
      : matchPath('/events', pathname) ||
          matchPath('/favourites', pathname) ||
          matchPath('/offers', pathname)
        ? 'events'
        : matchPath('/bookings/*', pathname)
          ? 'wallet'
          : undefined;
  if (session && tab) {
    return (
      <CustomerNavigation
        key={session.user.id}
        tab={tab}
        eventId={checkout?.params.eventId}
        appearance={appearance}
      />
    );
  }
  const workspace = Boolean(session && /^\/(admin|book|events)/.test(pathname));
  return (
    <header
      className={'site-header' + (workspace ? ' workspace-nav' : '')}
      data-theme={appearance.light ? 'light' : 'dark'}
    >
      <nav className="shell nav" aria-label="Main navigation">
        <Link
          className="wordmark"
          to={workspace ? (adminWorkspace ? '/admin' : '/events') : '/'}
        >
          <span className="brand-mark" aria-hidden="true">
            <Ticket size={21} />
          </span>{' '}
          Evenity
        </Link>
        <div className="nav-links">
          {session ? (
            <>
              {!adminWorkspace && (
                <>
                  <NavLink to="/events">Events</NavLink>
                  <NavLink to="/bookings">My Bookings</NavLink>
                </>
              )}
              {session.user.role === 'ADMIN' && (
                <NavLink to="/admin">Command centre</NavLink>
              )}
              {workspace && (
                <button
                  className="nav-icon"
                  aria-label={
                    appearance.light
                      ? 'Switch to dark theme'
                      : 'Switch to light theme'
                  }
                  title={appearance.light ? 'Dark theme' : 'Light theme'}
                  onClick={() =>
                    appearance.choose(appearance.light ? 'dark' : 'light')
                  }
                >
                  {appearance.light ? <Moon /> : <Sun />}
                </button>
              )}
              <span className="account-name" title={session.user.name}>
                {workspace
                  ? session.user.name
                      .trim()
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((word) => word[0])
                      .join('')
                      .toUpperCase()
                  : session.user.name}
              </span>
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
