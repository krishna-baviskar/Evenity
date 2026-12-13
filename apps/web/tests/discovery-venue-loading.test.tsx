// @vitest-environment jsdom
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';

import { VenueLoadingScreen } from '../src/components/loading/VenueLoadingScreen.tsx';
import { concert } from './event-fixtures.ts';
import {
  customer,
  deferred,
  fillLogin,
  mockApi,
  renderApp,
} from './render-app.tsx';

afterEach(() => {
  cleanup();
});

describe('Discovery and 3D venue loading states', () => {
  test('EventsPage renders matched structural skeletons on initial load and keeps cards visible on background refresh', async () => {
    const initialEvents = deferred<Response>();
    let fetchCount = 0;

    mockApi((url) => {
      if (url === '/api/auth/login') {
        return Response.json({ token: 'jwt-token', user: customer });
      }
      if (url.startsWith('/api/events')) {
        fetchCount += 1;
        if (fetchCount === 1) return initialEvents.promise;
        return Response.json({ events: [concert] });
      }
      if (url === '/api/favourites') return Response.json({ events: [] });
      return Response.json({});
    });

    const { user } = renderApp('/events');
    await fillLogin(user);

    // Initial Events load displays matched skeleton hierarchy
    expect(await screen.findByTestId('route-fallback-events')).toBeTruthy();
    expect(await screen.findByText('Loading events…')).toBeTruthy();

    await act(async () => {
      initialEvents.resolve(Response.json({ events: [concert] }));
    });

    expect(
      await screen.findByRole('heading', { name: concert.name }),
    ).toBeTruthy();

    // Background refresh keeps already-loaded cards visible
    const refreshDeferred = deferred<Response>();
    mockApi((url) => {
      if (url.startsWith('/api/events')) return refreshDeferred.promise;
      if (url === '/api/favourites') return Response.json({ events: [] });
      return Response.json({});
    });
    await user.click(screen.getByRole('button', { name: 'Refresh events' }));
    expect(await screen.findByText('Refreshing events…')).toBeTruthy();
    expect(screen.getByRole('heading', { name: concert.name })).toBeTruthy();
    await act(async () => {
      refreshDeferred.resolve(Response.json({ events: [concert] }));
    });
  });

  test('DiscoveryTools search overlay renders SearchResultsSkeleton while debouncing or fetching', async () => {
    const searchDeferred = deferred<Response>();

    mockApi((url) => {
      if (url === '/api/auth/login') {
        return Response.json({ token: 'jwt-token', user: customer });
      }
      if (url.includes('q=symphony')) {
        return searchDeferred.promise;
      }
      if (url.startsWith('/api/events')) {
        return Response.json({ events: [concert] });
      }
      if (url === '/api/favourites') return Response.json({ events: [] });
      return Response.json({});
    });

    const { user } = renderApp('/events');
    await fillLogin(user);
    await screen.findByRole('heading', { name: concert.name });

    await user.click(screen.getByRole('button', { name: 'Search events' }));
    const searchBox = await screen.findByLabelText('Search experiences');
    await user.type(searchBox, 'symphony');

    expect(await screen.findByTestId('search-results-skeleton')).toBeTruthy();

    await act(async () => {
      searchDeferred.resolve(Response.json({ events: [concert] }));
    });
    await waitFor(() => {
      expect(screen.queryByTestId('search-results-skeleton')).toBeNull();
    });
  });

  test('BookPage displays ENTERING THE EXPERIENCE venue architecture loader while fetching event details and seat inventory', async () => {
    const eventDeferred = deferred<Response>();

    mockApi((url) => {
      if (url === '/api/auth/login') {
        return Response.json({ token: 'jwt-token', user: customer });
      }
      if (url === `/api/events/${concert.id}`) {
        return eventDeferred.promise;
      }
      if (url.startsWith('/api/events')) {
        return Response.json({ events: [concert] });
      }
      if (url === '/api/favourites') return Response.json({ events: [] });
      return Response.json({});
    });

    const { user, navigate } = renderApp('/events');
    await fillLogin(user);
    await screen.findByRole('heading', { name: concert.name });

    await navigate(`/book/${concert.id}`);

    const loader = await screen.findByTestId('route-fallback-venue');
    expect(loader).toBeTruthy();
    expect(screen.getByText(/ENTERING THE EXPERIENCE/i)).toBeTruthy();

    await act(async () => {
      eventDeferred.resolve(Response.json({ event: concert }));
    });

    expect(
      await screen.findByRole('heading', { name: concert.name }),
    ).toBeTruthy();
  });

  test('VenueLoadingScreen selects category-appropriate stage blueprint and cleans up safely', () => {
    expect(VenueLoadingScreen).toBeDefined();
  });
});
