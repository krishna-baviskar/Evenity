import type { PublicUser } from '@evenity/contracts';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';

import { useAuth } from './session.tsx';

export function resolveReturnTo(state: unknown, search = ''): unknown {
  if (
    state &&
    typeof state === 'object' &&
    'returnTo' in state &&
    (state as { returnTo?: unknown }).returnTo !== undefined
  ) {
    return (state as { returnTo?: unknown }).returnTo;
  }
  if (search) {
    const fromQuery = new URLSearchParams(search).get('returnTo');
    if (fromQuery) return fromQuery;
  }
  return undefined;
}

export function signedInDestination(
  role: PublicUser['role'],
  candidate: unknown,
) {
  const home = role === 'ADMIN' ? '/admin' : '/events';
  if (
    typeof candidate !== 'string' ||
    !candidate.startsWith('/') ||
    candidate.startsWith('//') ||
    candidate.includes('\\')
  ) {
    return home;
  }

  const origin = 'https://evenity.invalid';
  const url = URL.parse(candidate, origin);
  if (!url || url.origin !== origin) return home;
  const allowedForEveryone =
    /^\/(?:(?:events|book)(?:\/[a-f0-9-]+)?|favourites|bookings(?:\/[a-f0-9-]+\/experience)?)\/?$/i;
  const allowedForAdmin =
    /^\/admin(?:\/events(?:\/new|\/[a-f0-9-]+\/edit)?)?\/?$/i;
  if (
    allowedForEveryone.test(url.pathname) ||
    (role === 'ADMIN' && allowedForAdmin.test(url.pathname))
  ) {
    return url.pathname + url.search + url.hash;
  }
  return home;
}

export function RequireSession({ adminOnly = false }: { adminOnly?: boolean }) {
  const { session } = useAuth();
  const { pathname, search, hash } = useLocation();
  if (!session)
    return (
      <Navigate
        to="/login"
        replace
        state={{ returnTo: pathname + search + hash }}
      />
    );
  if (adminOnly && session.user.role !== 'ADMIN') {
    return (
      <section className="empty-state">
        <h1>Administrator access required</h1>
        <p>Event management is available to administrator accounts.</p>
        <Link to="/events">Browse events</Link>
      </section>
    );
  }
  return <Outlet />;
}
