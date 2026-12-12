import { Suspense, lazy } from 'react';

import type { PortalDoorState } from './AuthPortalWebglCanvas.tsx';
import { useExperienceMode } from './experience-mode.tsx';

const AuthPortalWebglCanvas = lazy(() => import('./AuthPortalWebglCanvas.tsx'));

export function AuthEntrancePortal({
  doorState,
  destinationRole = 'CUSTOMER',
  subtitle,
}: {
  doorState: PortalDoorState;
  destinationRole?: 'CUSTOMER' | 'ADMIN';
  subtitle: string;
}) {
  const { mode, webglAvailable, reducedMotion } = useExperienceMode();
  const render3D = mode !== 'classic' && webglAvailable;

  if (!render3D) return null;

  return (
    <div
      className="auth-entrance-portal"
      data-testid="auth-entrance-portal"
      data-portal-state={doorState}
      aria-hidden="true"
    >
      <Suspense fallback={<div className="auth-portal-fallback" />}>
        <AuthPortalWebglCanvas
          doorState={doorState}
          destinationRole={destinationRole}
          reducedMotion={reducedMotion}
        />
      </Suspense>
      <div className="auth-portal-caption">
        <span className="venue-badge">
          {destinationRole === 'ADMIN'
            ? 'COMMAND CENTRE THRESHOLD'
            : 'ENTERTAINMENT UNIVERSE THRESHOLD'}
        </span>
        <span>{subtitle}</span>
      </div>
    </div>
  );
}
