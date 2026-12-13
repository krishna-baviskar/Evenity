import { Menu, Moon, Sparkles, Sun, Ticket, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

import { useAuth } from '../../auth/session.tsx';
import type { MotionOverride } from '../../hooks/useReducedMotion.ts';
import { useAppearance } from '../../ui/Appearance.tsx';

const SECTION_LINKS = [
  { id: 'experience', label: 'Experience', href: '#experience' },
  { id: 'upcoming-events', label: 'Live Events', href: '#upcoming-events' },
  { id: 'features', label: 'Features', href: '#features' },
  { id: 'how-it-works', label: 'How It Works', href: '#how-it-works' },
] as const;

export function LandingNavigation({
  reducedMotion,
  onToggleMotion,
}: {
  readonly reducedMotion: boolean;
  readonly onToggleMotion: (next: MotionOverride) => void;
}) {
  const { session, signOut } = useAuth();
  const appearance = useAppearance();
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState<string>('experience');
  const [mobileOpen, setMobileOpen] = useState(false);

  const menuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);

  const isAdmin = session?.user.role === 'ADMIN';

  useEffect(() => {
    const updateNavState = () => {
      const y = window.scrollY;
      setScrolled(y > 24);

      const viewportProbe = window.innerHeight * 0.36;
      const orderedIds = [
        'features',
        'upcoming-events',
        'how-it-works',
        'experience',
      ];
      for (const id of orderedIds) {
        const el = document.getElementById(id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= viewportProbe && rect.bottom >= 80) {
          setActiveSection(id);
          return;
        }
      }
      if (y < 200) {
        setActiveSection('experience');
      }
    };

    updateNavState();
    window.addEventListener('scroll', updateNavState, { passive: true });
    return () => window.removeEventListener('scroll', updateNavState);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const firstInteractive =
      drawerRef.current?.querySelector<HTMLElement>('a, button');
    firstInteractive?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMobileOpen(false);
        menuTriggerRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  const handleSectionClick = (
    event: React.MouseEvent<HTMLAnchorElement>,
    id: string,
  ) => {
    const target = document.getElementById(id);
    if (target) {
      event.preventDefault();
      setMobileOpen(false);
      setActiveSection(id);
      const offset = id === 'experience' ? 0 : 72;
      const y = window.scrollY + target.getBoundingClientRect().top - offset;
      window.scrollTo({
        top: Math.max(0, y),
        behavior: reducedMotion ? 'auto' : 'smooth',
      });
    } else {
      setMobileOpen(false);
    }
  };

  return (
    <header
      className={
        scrolled
          ? 'ev-landing-header ev-landing-header-scrolled'
          : 'ev-landing-header'
      }
      data-theme={appearance.light ? 'light' : 'dark'}
    >
      <nav className="ev-nav-container" aria-label="Main navigation">
        <Link to="/" className="ev-brand-link" aria-label="Evenity home">
          <span className="ev-brand-icon" aria-hidden="true">
            <Ticket size={19} />
          </span>
          <span className="ev-brand-wordmark">Evenity</span>
        </Link>

        <div className="ev-nav-center">
          {SECTION_LINKS.map((item) => {
            const active = activeSection === item.id;
            return (
              <a
                key={item.id}
                href={item.href}
                className={
                  active ? 'ev-nav-link ev-nav-link-active' : 'ev-nav-link'
                }
                aria-current={active ? 'location' : undefined}
                onClick={(e) => handleSectionClick(e, item.id)}
              >
                {item.label}
              </a>
            );
          })}
        </div>

        <div className="ev-nav-right">
          <button
            type="button"
            className="ev-icon-btn"
            aria-label={
              reducedMotion ? 'Enable scroll motion' : 'Reduce scroll motion'
            }
            title={
              reducedMotion
                ? 'Motion reduced — click to enable scroll animation'
                : 'Click to switch to static reduced-motion layout'
            }
            aria-pressed={reducedMotion}
            onClick={() => onToggleMotion(reducedMotion ? 'animate' : 'reduce')}
          >
            <Sparkles size={16} aria-hidden="true" />
          </button>

          <button
            type="button"
            className="ev-icon-btn"
            aria-label={
              appearance.light
                ? 'Switch to dark theme'
                : 'Switch to light theme'
            }
            title={
              appearance.light
                ? 'Switch to dark theme'
                : 'Switch to light theme'
            }
            onClick={() =>
              appearance.choose(appearance.light ? 'dark' : 'light')
            }
          >
            {appearance.light ? (
              <Moon size={17} aria-hidden="true" />
            ) : (
              <Sun size={17} aria-hidden="true" />
            )}
          </button>

          <div className="ev-nav-auth-desktop">
            {session ? (
              <>
                {!isAdmin && (
                  <Link to="/bookings" className="ev-nav-signin">
                    My Bookings
                  </Link>
                )}
                <Link
                  to={isAdmin ? '/admin' : '/events'}
                  className="ev-btn ev-btn-primary ev-btn-nav"
                >
                  {isAdmin ? 'Command Centre' : 'Events'}
                </Link>
                <button
                  type="button"
                  className="ev-nav-signin"
                  onClick={() => signOut()}
                >
                  Sign Out
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="ev-nav-signin">
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="ev-btn ev-btn-primary ev-btn-nav"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>

          <div className="ev-nav-mobile-actions">
            {session ? (
              <Link
                to={isAdmin ? '/admin' : '/events'}
                className="ev-btn ev-btn-primary ev-btn-nav-compact"
              >
                {isAdmin ? 'Command Centre' : 'Events'}
              </Link>
            ) : (
              <Link
                to="/register"
                className="ev-btn ev-btn-primary ev-btn-nav-compact"
              >
                Get Started
              </Link>
            )}

            <button
              ref={menuTriggerRef}
              type="button"
              className="ev-icon-btn ev-menu-trigger"
              aria-label={
                mobileOpen ? 'Close navigation menu' : 'Open navigation menu'
              }
              aria-expanded={mobileOpen}
              aria-controls="ev-mobile-drawer"
              onClick={() => setMobileOpen((prev) => !prev)}
            >
              {mobileOpen ? (
                <X size={19} aria-hidden="true" />
              ) : (
                <Menu size={19} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </nav>

      {mobileOpen && (
        <div
          id="ev-mobile-drawer"
          ref={drawerRef}
          className="ev-mobile-drawer"
          role="dialog"
          aria-label="Mobile navigation"
        >
          <div className="ev-mobile-drawer-links">
            {SECTION_LINKS.map((item) => (
              <a
                key={item.id}
                href={item.href}
                className={
                  activeSection === item.id
                    ? 'ev-mobile-link ev-mobile-link-active'
                    : 'ev-mobile-link'
                }
                onClick={(e) => handleSectionClick(e, item.id)}
              >
                {item.label}
              </a>
            ))}
          </div>

          <div className="ev-mobile-drawer-auth">
            {session ? (
              <>
                <Link
                  to={isAdmin ? '/admin' : '/events'}
                  className="ev-btn ev-btn-primary"
                  onClick={() => setMobileOpen(false)}
                >
                  {isAdmin ? 'Command Centre' : 'Events'}
                </Link>
                {!isAdmin && (
                  <Link
                    to="/bookings"
                    className="ev-btn ev-btn-secondary"
                    onClick={() => setMobileOpen(false)}
                  >
                    My Bookings
                  </Link>
                )}
                <button
                  type="button"
                  className="ev-btn ev-btn-secondary"
                  onClick={() => {
                    signOut();
                    setMobileOpen(false);
                  }}
                >
                  Sign Out
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="ev-btn ev-btn-secondary"
                  onClick={() => setMobileOpen(false)}
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="ev-btn ev-btn-primary"
                  onClick={() => setMobileOpen(false)}
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
