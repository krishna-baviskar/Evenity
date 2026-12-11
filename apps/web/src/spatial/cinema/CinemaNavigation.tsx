import {
  Aperture,
  Check,
  ChevronDown,
  CircleUserRound,
  Compass,
  LogOut,
  Moon,
  Search,
  Settings2,
  Sun,
  Ticket,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import type { useAppearance } from '../../ui/Appearance.tsx';
import { useAuth } from '../../auth/session.tsx';
import { ExperienceModeSwitch } from '../experience-mode.tsx';

export function CinemaNavigation({
  appearance,
}: {
  appearance: ReturnType<typeof useAppearance>;
}) {
  const { session, signOut } = useAuth();
  const navigate = useNavigate();
  const [menu, setMenu] = useState<'appearance' | 'account' | null>(null);
  const actions = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const outside = (event: PointerEvent) => {
      if (!actions.current?.contains(event.target as Node)) setMenu(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        actions.current
          ?.querySelector<HTMLButtonElement>('[aria-expanded="true"]')
          ?.focus();
        setMenu(null);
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
    <header className="cin-nav">
      <Link className="cin-brand" to="/events">
        <span className="cin-brand-icon">
          <Aperture size={27} strokeWidth={1.7} />
        </span>
        <span>
          EVENITY<small>Cinema hall</small>
        </span>
      </Link>
      <nav className="cin-destinations cin-glass" aria-label="Main navigation">
        <Link to="/events">
          <Compass />
          Explore
        </Link>
        <span aria-current="page">Cinema</span>
        <Link to="/bookings">
          <Ticket />
          My Tickets
        </Link>
      </nav>
      <div className="cin-utilities" ref={actions}>
        <Link
          to="/events"
          className="cin-round"
          aria-label="Search events"
          title="Search events"
        >
          <Search />
        </Link>
        <button
          className="cin-round"
          aria-label="Appearance"
          title="Appearance"
          aria-expanded={menu === 'appearance'}
          onClick={() => setMenu(menu === 'appearance' ? null : 'appearance')}
        >
          <ThemeIcon />
        </button>
        <button
          className="cin-account"
          aria-label="Profile and experience mode"
          title="Profile and experience mode"
          aria-expanded={menu === 'account'}
          onClick={() => setMenu(menu === 'account' ? null : 'account')}
        >
          <CircleUserRound />
          <ChevronDown size={13} />
        </button>
        {menu && (
          <section
            className="cin-menu cin-glass"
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
                      setMenu(null);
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
              </>
            ) : (
              <>
                <h2>{session?.user.name}</h2>
                <Link className="cin-mobile-destination" to="/events">
                  Explore events
                </Link>
                <Link className="cin-mobile-destination" to="/bookings">
                  My Tickets
                </Link>
                <p>
                  <Settings2 size={15} /> Experience mode
                </p>
                <ExperienceModeSwitch compact />
                {session?.user.role === 'ADMIN' && (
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
