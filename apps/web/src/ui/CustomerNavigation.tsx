import { DiscoveryTools } from '../events/DiscoveryTools.tsx';
import { CityChooser } from '../events/CityChooser.tsx';
import {
  Check,
  ChevronDown,
  CircleUserRound,
  Compass,
  Search,
  LogOut,
  LayoutDashboard,
  Moon,
  Sun,
  Ticket,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import { useAuth } from '../auth/session.tsx';
import {
  useExperienceMode,
  type ExperiencePreference,
} from '../spatial/experience-mode.tsx';
import type { useAppearance } from './Appearance.tsx';
import { NotificationBell } from './NotificationBell.tsx';
import './customer-navigation.css';

export function CustomerNavigation({
  appearance,
  tab,
}: {
  appearance: ReturnType<typeof useAppearance>;
  tab: 'events' | 'booking' | 'wallet' | 'admin';
}) {
  const { session, signOut } = useAuth();
  const experience = useExperienceMode();
  const navigate = useNavigate();
  const location = useLocation();
  const [menu, setMenu] = useState<
    'appearance' | 'account' | 'notifications' | 'discovery' | null
  >(null);
  const actions = useRef<HTMLDivElement>(null);
  useEffect(() => setMenu(null), [location.key]);
  function closeMenu() {
    actions.current
      ?.querySelector<HTMLButtonElement>('button[aria-expanded="true"]')
      ?.focus();
    setMenu(null);
  }
  useEffect(() => {
    if (!menu) return;
    const outside = (event: PointerEvent) => {
      if (!actions.current?.contains(event.target as Node)) setMenu(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) {
        closeMenu();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [menu]);
  const ThemeIcon = appearance.light ? Sun : Moon;
  return (
    <header
      className="workspace-nav customer-nav"
      data-admin={tab === 'admin' ? true : undefined}
      data-theme={appearance.light ? 'light' : 'dark'}
    >
      <Link
        className="customer-brand"
        to={tab === 'admin' ? '/admin' : '/events'}
        aria-label="Evenity"
      >
        <span className="customer-brand-icon" aria-hidden="true">
          <Ticket size={19} strokeWidth={2.1} />
        </span>
        <span>Evenity</span>
      </Link>
      <nav
        className="customer-tabs"
        data-active={tab}
        aria-label="Main navigation"
      >
        {tab === 'admin' ? (
          <Link to="/admin" aria-current="page">
            <LayoutDashboard />
            Command centre
          </Link>
        ) : (
          <>
            <Link
              to="/events"
              aria-current={tab === 'events' ? 'page' : undefined}
            >
              <Compass />
              Events
            </Link>
            <Link
              to="/bookings"
              aria-current={tab === 'wallet' ? 'page' : undefined}
            >
              <Ticket />
              My Bookings
            </Link>
          </>
        )}
      </nav>
      <div
        className="customer-utilities"
        ref={actions}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setMenu(null);
        }}
      >
        {tab !== 'admin' && (
          <>
            <button
              className="customer-tool compact-discovery"
              title="Discovery tools"
              aria-label="Discovery tools"
              aria-expanded={menu === 'discovery'}
              onClick={() => setMenu(menu === 'discovery' ? null : 'discovery')}
            >
              <Search />
            </button>
            <div
              className="navbar-discovery-tools"
              data-expanded={menu === 'discovery'}
            >
              <DiscoveryTools />
              <CityChooser />
            </div>
            {session && (
              <NotificationBell
                open={menu === 'notifications'}
                onToggle={() =>
                  setMenu(menu === 'notifications' ? null : 'notifications')
                }
                onClose={closeMenu}
              />
            )}
          </>
        )}
        <button
          className="customer-tool"
          aria-label="Appearance"
          title="Appearance"
          aria-expanded={menu === 'appearance'}
          onClick={() => setMenu(menu === 'appearance' ? null : 'appearance')}
        >
          <ThemeIcon />
        </button>
        {session ? (
          <button
            className="customer-tool customer-account"
            aria-label="Profile"
            title="Profile"
            aria-expanded={menu === 'account'}
            onClick={() => setMenu(menu === 'account' ? null : 'account')}
          >
            <CircleUserRound />
            <ChevronDown size={13} />
          </button>
        ) : (
          <div
            className="customer-guest-auth"
            data-testid="guest-auth-controls"
          >
            <Link
              to="/login"
              state={{
                returnTo: location.pathname + location.search + location.hash,
              }}
              className="customer-tool customer-guest-link"
            >
              Sign in
            </Link>
            <Link
              to="/register"
              state={{
                returnTo: location.pathname + location.search + location.hash,
              }}
              className="customer-tool customer-guest-link customer-guest-cta"
            >
              Sign up
            </Link>
          </div>
        )}
        {(menu === 'appearance' || menu === 'account') && (
          <section
            className="customer-menu"
            aria-label={menu === 'appearance' ? 'Appearance' : 'Profile'}
          >
            {menu === 'appearance' ? (
              <>
                <h2>Appearance</h2>
                {(['dark', 'light', 'system'] as const).map((value) => (
                  <button
                    key={value}
                    aria-pressed={appearance.preference === value}
                    onClick={() => {
                      appearance.choose(value);
                      closeMenu();
                    }}
                  >
                    {value === 'system'
                      ? 'System preference'
                      : value === 'dark'
                        ? 'Dark'
                        : 'Light'}
                    {appearance.preference === value && <Check size={16} />}
                  </button>
                ))}
                <hr className="customer-menu-rule" />
                <h2>Rendering</h2>
                {(
                  [
                    ['auto', 'Auto'],
                    ['cinematic', 'Cinematic 3D'],
                    ['performance', 'Performance 3D'],
                    ['classic', 'Classic 2D'],
                  ] as const satisfies ReadonlyArray<
                    [ExperiencePreference, string]
                  >
                ).map(([value, label]) => (
                  <button
                    key={value}
                    aria-pressed={experience.preference === value}
                    onClick={() => {
                      experience.choosePreference(value);
                      closeMenu();
                    }}
                  >
                    {label}
                    {experience.preference === value && <Check size={16} />}
                  </button>
                ))}
              </>
            ) : (
              <>
                <h2>{session?.user.name}</h2>
                {tab !== 'admin' && (
                  <>
                    <Link to="/favourites">Saved favourites</Link>
                    <Link to="/offers">Offers & coupons</Link>
                  </>
                )}
                {session?.user.role === 'ADMIN' && tab !== 'admin' && (
                  <Link to="/admin">Command centre</Link>
                )}
                <button
                  onClick={() => {
                    signOut();
                    navigate('/login', { replace: true });
                  }}
                >
                  <LogOut size={15} /> Sign out
                </button>
              </>
            )}
          </section>
        )}
      </div>
    </header>
  );
}
