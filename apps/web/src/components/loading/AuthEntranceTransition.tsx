import { useEffect, useRef, useState } from 'react';

import { useAuth } from '../../auth/session.tsx';
import { useReducedMotion } from '../../hooks/useReducedMotion.ts';
import { LOADING_MESSAGES } from '../../lib/loading/index.ts';
import '../../styles/loading.css';
import { useAppearance } from '../../ui/Appearance.tsx';
import { BrandLoadingIndicator } from './BrandLoadingIndicator.tsx';

export function AuthEntranceTransition() {
  const { session } = useAuth();
  const { light } = useAppearance();
  const { reducedMotion } = useReducedMotion();
  const previousUserId = useRef<string | null>(session?.user.id ?? null);
  const [bannerRole, setBannerRole] = useState<'CUSTOMER' | 'ADMIN' | null>(
    null,
  );

  const isJsdom =
    typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);

  useEffect(() => {
    const currentId = session?.user.id ?? null;
    const prevId = previousUserId.current;
    previousUserId.current = currentId;

    if (!currentId || currentId === prevId || isJsdom || reducedMotion) {
      setBannerRole(null);
      return;
    }

    const role = session?.user.role === 'ADMIN' ? 'ADMIN' : 'CUSTOMER';
    setBannerRole(role);

    const timer = window.setTimeout(() => {
      setBannerRole(null);
    }, 360);

    return () => {
      window.clearTimeout(timer);
    };
  }, [session?.user.id, session?.user.role, isJsdom, reducedMotion]);

  if (!bannerRole) return null;

  const message =
    bannerRole === 'ADMIN'
      ? LOADING_MESSAGES.auth.adminInit
      : LOADING_MESSAGES.auth.customerEntrance;

  return (
    <div
      style={{
        position: 'fixed',
        top: '1.15rem',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 9000,
        pointerEvents: 'none',
      }}
      data-testid="auth-entrance-transition"
      data-theme={light ? 'light' : 'dark'}
      role="status"
      aria-live="polite"
    >
      <div className="ev-background-hud">
        <BrandLoadingIndicator message={message} light={light} />
      </div>
    </div>
  );
}
