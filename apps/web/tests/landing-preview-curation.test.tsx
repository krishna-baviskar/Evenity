// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';

import { selectFeaturedPreviewEvents } from '../src/components/landing/curatePreviewEvents.ts';
import { concert } from './event-fixtures.ts';
import { mockApi, renderApp } from './render-app.tsx';

afterEach(() => {
  cleanup();
});

function makeEvent(
  index: number,
  overrides: Partial<typeof concert> = {},
): typeof concert {
  const padded = String(index).padStart(2, '0');
  return {
    ...concert,
    id: `00000000-0000-4000-8000-0000000000${padded}`,
    eventCode: `EVT-${padded}`,
    name: `Showcase Event ${padded}`,
    dateTime: `2099-03-${String((index % 28) + 1).padStart(2, '0')}T18:00:00.000Z`,
    ...overrides,
  };
}

describe('Landing page curated preview and Show More Events CTA', () => {
  test('selectFeaturedPreviewEvents deduplicates series screenings, balances categories, prioritizes availability, and caps at 6', () => {
    const sharedMovieSeries = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
    const candidates = [
      // Three screenings of the same movie should collapse to one slot
      makeEvent(1, {
        name: 'Horizon Screening 1',
        category: 'cinema',
        seriesId: sharedMovieSeries,
      }),
      makeEvent(2, {
        name: 'Horizon Screening 2',
        category: 'cinema',
        seriesId: sharedMovieSeries,
      }),
      makeEvent(3, {
        name: 'Horizon Screening 3',
        category: 'cinema',
        seriesId: sharedMovieSeries,
      }),
      // Sold-out cinema event should rank after available events
      makeEvent(4, {
        name: 'Sold Out Indie Film',
        category: 'cinema',
        seatsAvailable: 0,
      }),
      makeEvent(5, { name: 'Jazz Quartet Night', category: 'concert' }),
      makeEvent(6, { name: 'Standup Club Live', category: 'comedy' }),
      makeEvent(7, { name: 'Stage Drama', category: 'theatre' }),
      makeEvent(8, { name: 'Symphony Musical', category: 'musical' }),
      makeEvent(9, { name: 'Tech Summit', category: 'conference' }),
      makeEvent(10, { name: 'Another Concert', category: 'concert' }),
      makeEvent(11, { name: 'Another Cinema', category: 'cinema' }),
    ];

    const selected = selectFeaturedPreviewEvents(
      candidates,
      Date.parse('2026-12-13T10:00:00.000Z'),
      6,
    );

    expect(selected).toHaveLength(6);
    expect(
      selected.filter((e) => e.seriesId === sharedMovieSeries),
    ).toHaveLength(1);
    expect(selected.every((e) => e.seatsAvailable > 0)).toBe(true);

    const uniqueCategories = new Set(selected.map((e) => e.category));
    expect(uniqueCategories.size).toBeGreaterThanOrEqual(5);

    // Fewer than 6 events returns only genuine existing records
    expect(
      selectFeaturedPreviewEvents(
        candidates.slice(4, 7),
        Date.parse('2026-12-13T10:00:00.000Z'),
        6,
      ),
    ).toHaveLength(3);
  });

  test('Landing page displays four curated event cards and navigates directly to /events via Show More Events', async () => {
    const events = [
      makeEvent(9, { name: 'Cinema Alpha', category: 'cinema' }),
      makeEvent(2, { name: 'Concert Beta', category: 'concert' }),
      makeEvent(3, { name: 'Comedy Gamma', category: 'comedy' }),
      makeEvent(4, { name: 'Theatre Delta', category: 'theatre' }),
      makeEvent(5, { name: 'Musical Epsilon', category: 'musical' }),
      makeEvent(6, { name: 'Summit Zeta', category: 'conference' }),
      makeEvent(7, { name: 'Cinema Eta', category: 'cinema' }),
      makeEvent(8, { name: 'Concert Theta', category: 'concert' }),
    ];

    mockApi((url) => {
      if (url.includes('/public/events')) {
        return Response.json({ events: [...events].reverse() });
      }
      return Response.json({ events: [] });
    });

    const { user, router } = renderApp('/');
    const refreshBtn = await screen.findByRole('button', {
      name: /Refresh events/i,
    });
    await user.click(refreshBtn);

    const section = await screen.findByRole('region', {
      name: /next unforgettable/i,
    });
    const cards = await within(section).findAllByRole('article');
    expect(cards[0]?.textContent).toMatch(/cinema/i);
    const filters = within(section).getByRole('group', {
      name: 'Filter by category',
    });
    expect(within(filters).getAllByRole('button')[1]?.textContent).toMatch(
      /cinema/i,
    );
    expect(cards).toHaveLength(4);

    const showMore = within(section).getByRole('link', {
      name: /Show More Events/i,
    });
    expect(showMore.getAttribute('href')).toBe('/events');

    await user.click(showMore);
    expect(router.state.location.pathname).toBe('/events');
    expect(screen.queryByRole('heading', { name: 'Welcome back.' })).toBeNull();
  });
});
