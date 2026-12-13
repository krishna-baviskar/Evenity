import {
  ChevronDown,
  CircleUserRound,
  LogOut,
  Moon,
  Search,
  Sun,
  Ticket,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import { useAuth } from '../../auth/session.tsx';
import { useAppearance } from '../../ui/Appearance.tsx';

const SECTION_LINKS = [
  { id: 'experience', label: 'Experience', href: '#experience' },
  { id: 'upcoming-events', label: 'Live Events', href: '#upcoming-events' },
  { id: 'features', label: 'Features', href: '#features' },
  { id: 'how-it-works', label: 'How It Works', href: '#how-it-works' },
] as const;

type SectionId = (typeof SECTION_LINKS)[number]['id'];

export function LandingNavigation({
  reducedMotion,
  mode = 'landing',
}: {
  readonly reducedMotion: boolean;
  readonly mode?: 'landing' | 'legal' | undefined;
}) {
  const { session, signOut } = useAuth();
  const appearance = useAppearance();
  const location = useLocation();
  const navigate = useNavigate();

  const [scrolled, setScrolled] = useState(mode === 'legal');
  const [activeSection, setActiveSection] = useState<SectionId>('experience');
  const [menu, setMenu] = useState<'account' | null>(null);
  const utilitiesRef = useRef<HTMLDivElement | null>(null);

  const isAdmin = session?.user.role === 'ADMIN';

  useEffect(() => {
    setMenu(null);
  }, [location.key]);

  useEffect(() => {
    const updateNavState = () => {
      const y = window.scrollY;
      setScrolled(y > 24);

      if (y < 180) {
        setActiveSection('experience');
        return;
      }

      const viewportProbe = window.innerHeight * 0.38;

      const featuresEl = document.getElementById('features');
      if (featuresEl) {
        const rect = featuresEl.getBoundingClientRect();
        if (rect.top <= viewportProbe) {
          setActiveSection('features');
          return;
        }
      }

      const liveEventsEl = document.getElementById('upcoming-events');
      if (liveEventsEl) {
        const rect = liveEventsEl.getBoundingClientRect();
        if (rect.top <= viewportProbe) {
          setActiveSection('upcoming-events');
          return;
        }
      }

      const experienceEl = document.getElementById('experience');
      if (experienceEl) {
        const rect = experienceEl.getBoundingClientRect();
        if (rect.bottom > window.innerHeight * 0.4) {
          setActiveSection('how-it-works');
          return;
        }
      }
    };

    updateNavState();
    window.addEventListener('scroll', updateNavState, { passive: true });
    return () => window.removeEventListener('scroll', updateNavState);
  }, []);

  const closeMenu = () => {
    utilitiesRef.current
      ?.querySelector<HTMLButtonElement>('button[aria-expanded="true"]')
      ?.focus();
    setMenu(null);
  };

  useEffect(() => {
    if (!menu) return;
    const handleOutside = (event: PointerEvent) => {
      if (!utilitiesRef.current?.contains(event.target as Node)) {
        setMenu(null);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMenu();
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [menu]);

  const scrollToSection = (id: SectionId) => {
    if (id === 'experience') {
      window.scrollTo({
        top: 0,
        behavior: reducedMotion ? 'auto' : 'smooth',
      });
      setActiveSection('experience');
      return true;
    }
    const target = document.getElementById(id);
    if (!target) return false;
    const offset = id === 'how-it-works' ? 0 : 76;
    const y = window.scrollY + target.getBoundingClientRect().top - offset;
    window.scrollTo({
      top: Math.max(0, y),
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
    setActiveSection(id);
    return true;
  };

  const handleSectionClick = (
    event: React.MouseEvent<HTMLAnchorElement>,
    id: SectionId,
  ) => {
    if (scrollToSection(id)) {
      event.preventDefault();
    }
    setMenu(null);
  };

  const handleSearchEventsClick = () => {
    setMenu(null);
    if (mode === 'legal') {
      navigate(
        session && !isAdmin
          ? '/events#event-search'
          : session && isAdmin
            ? '/admin'
            : '/#upcoming-events',
      );
      return;
    }
    if (scrollToSection('upcoming-events')) {
      window.setTimeout(
        () => {
          const searchInput = document.querySelector<HTMLInputElement>(
            'input[aria-label="Search published events"]',
          );
          searchInput?.focus({ preventScroll: true });
        },
        reducedMotion ? 0 : 280,
      );
      return;
    }
    if (session && !isAdmin) {
      navigate('/events#event-search');
    }
  };

  return (
    <header
      className={
        scrolled || mode === 'legal'
          ? 'ev-landing-header ev-landing-header-scrolled'
          : 'ev-landing-header'
      }
      data-theme={appearance.light ? 'light' : 'dark'}
    >
      <div className="ev-taskbar-inner">
        <Link to="/" className="ev-brand-link">
          <span className="ev-brand-icon" aria-hidden="true">
            <Ticket size={19} strokeWidth={2.1} />
          </span>
          <span className="ev-brand-wordmark">Evenity</span>
        </Link>

        {mode === 'legal' ? (
          <nav
            className="ev-taskbar-tabs ev-legal-tabs"
            aria-label="Main navigation"
          >
            <Link to="/">Home</Link>
            <Link
              to="/privacy-policy"
              aria-current={
                location.pathname.toLowerCase().startsWith('/privacy-policy')
                  ? 'page'
                  : undefined
              }
            >
              Privacy Policy
            </Link>
            <Link
              to="/terms-and-conditions"
              aria-current={
                location.pathname
                  .toLowerCase()
                  .startsWith('/terms-and-conditions')
                  ? 'page'
                  : undefined
              }
            >
              Terms &amp; Conditions
            </Link>
          </nav>
        ) : (
          <nav
            className="ev-taskbar-tabs"
            data-active={activeSection}
            aria-label="Main navigation"
          >
            {SECTION_LINKS.map((item) => {
              const active = activeSection === item.id;
              return (
                <a
                  key={item.id}
                  href={item.href}
                  aria-current={active ? 'location' : undefined}
                  onClick={(e) => handleSectionClick(e, item.id)}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>
        )}

        <div
          className="ev-taskbar-utilities"
          ref={utilitiesRef}
          onBlur={(e) => {
            if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) {
              setMenu(null);
            }
          }}
        >
          <button
            type="button"
            className="ev-taskbar-tool"
            aria-label="Search events"
            title="Search events"
            onClick={handleSearchEventsClick}
          >
            <Search aria-hidden="true" />
          </button>

          <button
            type="button"
            className="ev-taskbar-tool"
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
            {!appearance.light ? (
              <Sun aria-hidden="true" />
            ) : (
              <Moon aria-hidden="true" />
            )}
          </button>

          {!session ? (
            <>
              <Link className="ev-header-signin" to="/login">
                Sign In
              </Link>
              <Link className="ev-header-start" to="/register">
                Get Started
              </Link>
            </>
          ) : (
            <button
              type="button"
              className="ev-taskbar-tool ev-taskbar-account"
              aria-label="Account menu"
              title="Account menu"
              aria-expanded={menu === 'account'}
              onClick={() => setMenu(menu === 'account' ? null : 'account')}
            >
              <CircleUserRound aria-hidden="true" />
              <ChevronDown size={13} aria-hidden="true" />
            </button>
          )}

          {session && menu === 'account' && (
            <div
              className="ev-taskbar-menu"
              role="dialog"
              aria-label="Account menu"
            >
              <p className="ev-taskbar-menu-heading">{session.user.name}</p>
              {isAdmin ? (
                <Link to="/admin" onClick={() => setMenu(null)}>
                  Command Centre
                </Link>
              ) : (
                <>
                  <Link to="/events" onClick={() => setMenu(null)}>
                    Events
                  </Link>
                  <Link to="/bookings" onClick={() => setMenu(null)}>
                    My Bookings
                  </Link>
                  <Link to="/favourites" onClick={() => setMenu(null)}>
                    Saved favourites
                  </Link>
                  <Link to="/offers" onClick={() => setMenu(null)}>
                    Offers & coupons
                  </Link>
                </>
              )}
              <hr className="ev-taskbar-menu-rule" />
              <button
                type="button"
                onClick={() => {
                  signOut();
                  setMenu(null);
                }}
              >
                <span>Sign out</span>
                <LogOut size={15} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
