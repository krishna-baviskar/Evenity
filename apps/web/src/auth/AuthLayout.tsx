import { memo, useEffect, useRef, useState, type RefObject } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { Moon, Pause, Play, Sun, Ticket } from 'lucide-react';

import { useAppearance } from '../ui/Appearance.tsx';
import './auth.css';

export type AuthDraft = { email: RefObject<string> };

const Machine = memo(function Machine() {
  const host = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [ready, setReady] = useState(false);
  const pause = useRef(false);
  useEffect(() => {
    pause.current = paused;
  }, [paused]);
  useEffect(() => {
    const element = host.current;
    if (!element || !window.WebGL2RenderingContext) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let disposed = false;
    let stop: (() => void) | undefined;
    const load = async () => {
      stop?.();
      stop = undefined;
      setReady(false);
      if (motion.matches) return;
      const { mountMachine } = await import('./machine.ts');
      if (disposed || motion.matches || stop) return;
      stop = mountMachine(
        element,
        () => pause.current,
        () => setReady(false),
      );
      setReady(true);
    };
    const update = () => {
      void load().catch(() => setReady(false));
    };
    update();
    motion.addEventListener('change', update);
    return () => {
      disposed = true;
      stop?.();
      motion.removeEventListener('change', update);
    };
  }, []);
  return (
    <aside
      className="auth-visual"
      data-testid="auth-machine"
      aria-label="Mechanical sculpture"
    >
      <div
        className="auth-machine-viewport auth-portal-canvas"
        ref={host}
        aria-hidden="true"
      />
      {ready && (
        <button
          type="button"
          aria-label={paused ? 'Play animation' : 'Pause animation'}
          onClick={() => setPaused(!paused)}
        >
          {paused ? <Play size={16} /> : <Pause size={16} />}
        </button>
      )}
    </aside>
  );
});

export default function AuthLayout() {
  const email = useRef('');
  const appearance = useAppearance();
  const theme = appearance.light ? 'light' : 'dark';

  return (
    <div className="auth-world" data-theme={theme}>
      <div className="auth-window">
        <div className="auth-header" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <button
          type="button"
          className="auth-theme-toggle"
          aria-label={
            appearance.light ? 'Switch to dark theme' : 'Switch to light theme'
          }
          title={
            appearance.light ? 'Switch to dark theme' : 'Switch to light theme'
          }
          onClick={() => appearance.choose(appearance.light ? 'dark' : 'light')}
        >
          {appearance.light ? (
            <Moon size={15} aria-hidden="true" />
          ) : (
            <Sun size={15} aria-hidden="true" />
          )}
        </button>
        <div className="auth-body">
          <div className="auth-column">
            <div className="auth-content">
              <Link className="auth-brand" to="/">
                <Ticket size={32} strokeWidth={2.6} /> Evenity
              </Link>
              <Outlet context={{ email } satisfies AuthDraft} />
            </div>
            <footer>
              &copy; {new Date().getFullYear()} Evenity. All rights reserved.
            </footer>
          </div>
          <Machine />
        </div>
      </div>
    </div>
  );
}
