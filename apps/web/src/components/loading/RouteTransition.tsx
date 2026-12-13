import type { ReactNode } from 'react';

import { useReducedMotion } from '../../hooks/useReducedMotion.ts';
import '../../styles/loading.css';

export function RouteTransition({
  routeKey,
  children,
}: {
  readonly routeKey: string;
  readonly children: ReactNode;
}) {
  const { reducedMotion } = useReducedMotion();

  if (reducedMotion) {
    return <div data-route-key={routeKey}>{children}</div>;
  }

  return (
    <div key={routeKey} data-route-key={routeKey} className="ev-route-stage">
      {children}
    </div>
  );
}
