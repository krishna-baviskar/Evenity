import { memo, useEffect, useRef, useState, type RefObject } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { Pause, Play, Ticket } from 'lucide-react';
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
  return (
    <div className="auth-world">
      <div className="auth-window">
        <div className="auth-header" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <div className="auth-body">
          <div className="auth-column">
            <div className="auth-content">
              <Link className="auth-brand" to="/">
                <Ticket size={32} strokeWidth={2.8} /> Evenity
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
