import { Moon, Settings2, Sun, Ticket } from 'lucide-react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';

import { useAuth } from '../auth/session.tsx';
import { ExperienceModeSwitch } from '../spatial/experience-mode.tsx';
import { Button } from './forms.tsx';
import { useAppearance } from './Appearance.tsx';

export function Navigation() {
  const { session, signOut } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const appearance = useAppearance();
  const workspace = Boolean(session && /^\/(admin|book|events)/.test(pathname));
  const adminWorkspace =
    session?.user.role === 'ADMIN' && pathname.startsWith('/admin');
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
          {!workspace && <ExperienceModeSwitch compact />}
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
                <div className="workspace-tools">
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
                  <details className="workspace-settings">
                    <summary
                      className="nav-icon"
                      aria-label="Experience settings"
                      title="Experience settings"
                    >
                      <Settings2 />
                    </summary>
                    <ExperienceModeSwitch compact />
                  </details>
                </div>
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
