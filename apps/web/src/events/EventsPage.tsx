import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useViewingHistory } from './viewing-history.ts';
import { useCityPreference } from './city-preference.ts';
import { RefreshCw } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { z } from 'zod';

import { useOptionalAccountApi } from '../auth/session.tsx';
import { BrandLoadingIndicator } from '../components/loading/BrandLoadingIndicator.tsx';
import {
  EventsPageSkeleton,
  SearchResultsSkeleton,
} from '../components/loading/LoadingSkeletons.tsx';
import { useStartClock } from '../lib/time.tsx';
import { LoadError } from '../ui/feedback.tsx';
import { EventCard } from './EventCard.tsx';
import { DiscoveryCollections, Collection } from './DiscoveryCollections.tsx';
import { FeaturedEvents } from './FeaturedEvents.tsx';
import { SearchForm } from './SearchForm.tsx';
import { discoveryEvents, favouriteEvents } from './queries.ts';
import { readFilters, searchFilters } from './search-input.ts';

export default function EventsPage({
  choosingEvent = false,
  favouritesOnly = false,
}: {
  choosingEvent?: boolean;
  favouritesOnly?: boolean;
}) {
  const api = useOptionalAccountApi();
  const accountScope = api?.accountId ?? 'guest';
  const [params, setParams] = useSearchParams();
  const filters = favouritesOnly ? {} : readFilters(params);
  const { city: preferredCity, choose: rememberCity } =
    useCityPreference(accountScope);
  if (!favouritesOnly && !filters.city && preferredCity)
    filters.city = preferredCity;
  const searching = Object.keys(filters).length > 0;
  const parsed = searchFilters.safeParse(filters);
  const catalogue = useQuery({
    ...discoveryEvents(api),
    enabled: parsed.success && !favouritesOnly,
  });
  const matches = useQuery({
    ...discoveryEvents(
      api,
      searching && parsed.success ? parsed.data : undefined,
    ),
    enabled: parsed.success && searching,
  });
  const favourites = useQuery({
    ...favouriteEvents(api),
    enabled: Boolean(api) && favouritesOnly,
  });
  const events = favouritesOnly ? favourites : searching ? matches : catalogue;
  const history = useViewingHistory(accountScope);
  const [showHistory, setShowHistory] = useState(false);
  const listed = events.data?.events ?? [];
  const byId = new Map(listed.map((event) => [event.id, event]));
  const recent = history.ids.flatMap((id) => byId.get(id) ?? []);
  const viewingRecent = !favouritesOnly && showHistory && recent.length > 0;
  const visibleEvents = viewingRecent ? recent : listed;
  const categories = [
    ...new Set(catalogue.data?.events.map((event) => event.category)),
  ];
  const now = useStartClock(
    events.data?.events.map((event) => event.dateTime) ?? [],
  );
  const empty =
    parsed.success && events.isSuccess && !events.data.events.length;
  const refreshButton = (
    <button
      type="button"
      className={empty ? 'button' : 'refresh-events'}
      disabled={events.isFetching || !parsed.success}
      aria-label="Refresh events"
      onClick={() => {
        if (favouritesOnly) {
          void favourites.refetch();
          return;
        }
        void catalogue.refetch();
        if (searching) void matches.refetch();
      }}
    >
      {events.isFetching && !events.isPending ? (
        <BrandLoadingIndicator message="Refreshing events…" />
      ) : (
        <>
          <RefreshCw size={16} aria-hidden="true" />
          <span>Refresh events</span>
        </>
      )}
    </button>
  );

  const discovery = !choosingEvent && !favouritesOnly;
  const browse =
    discovery &&
    Object.keys(filters).every((key) => key === 'city') &&
    !viewingRecent;
  const cards = visibleEvents.map((event) => (
    <EventCard key={event.id} event={event} now={now} onView={history.record} />
  ));
  return (
    <section
      className={
        'page-stack programme' + (discovery ? ' customer-discovery' : '')
      }
    >
      {browse && listed.length > 0 && (
        <FeaturedEvents
          cinematic
          events={listed}
          now={now}
          onView={history.record}
        />
      )}
      <div className="programme-intro">
        <header className="page-heading">
          <h1>
            {favouritesOnly
              ? 'Favourites'
              : choosingEvent
                ? 'Choose an event'
                : 'Events'}
          </h1>
          {!favouritesOnly && !choosingEvent && (
            <p>Discover and book live experiences.</p>
          )}
          <div className="actions">
            <Link to={favouritesOnly ? '/events' : '/favourites'}>
              {favouritesOnly ? 'Discover events' : 'Favourites'}
            </Link>
            {!favouritesOnly && <Link to="/offers">Offers</Link>}
          </div>
        </header>
        {discovery && Object.keys(filters).some((k) => k !== 'city') && (
          <section aria-label="Applied filters" className="actions">
            <strong>
              {listed.length} matching{' '}
              {listed.length === 1 ? 'event' : 'events'}
            </strong>
            {Object.entries(filters)
              .filter(([k]) => k !== 'city')
              .map(([k, v]) => (
                <button
                  key={k}
                  onClick={() => {
                    const next = new URLSearchParams(params);
                    next.delete(k);
                    setParams(next);
                  }}
                  aria-label={'Remove ' + k}
                >
                  {k} &middot; {v} &times;
                </button>
              ))}
            <button
              onClick={() =>
                setParams(filters.city ? { city: filters.city } : {})
              }
            >
              Clear filters
            </button>
          </section>
        )}
        {choosingEvent && (
          <SearchForm
            values={filters}
            urlErrors={
              parsed.success ? {} : z.flattenError(parsed.error).fieldErrors
            }
            apply={(values) => {
              if (preferredCity && !values.city) rememberCity('');
              const next = new URLSearchParams(values);
              if (next.toString() === params.toString()) void events.refetch();
              else setParams(next);
            }}
          />
        )}
      </div>
      {!favouritesOnly && categories.length > 0 && (
        <div
          className="category-nav"
          role="group"
          aria-label="Browse by category"
        >
          <button
            aria-pressed={!filters.category}
            onClick={() => {
              const next = new URLSearchParams(params);
              next.delete('category');
              setParams(next);
            }}
          >
            All events
          </button>
          {categories.map((category) => (
            <button
              key={category}
              aria-pressed={category === filters.category?.toLowerCase()}
              onClick={() => {
                const next = new URLSearchParams(params);
                next.set('category', category);
                setParams(next);
              }}
            >
              {category}
            </button>
          ))}
        </div>
      )}
      {!discovery &&
        !choosingEvent &&
        parsed.success &&
        events.isSuccess &&
        events.data.events.length > 0 && (
          <FeaturedEvents
            events={events.data.events}
            now={now}
            onView={history.record}
          />
        )}
      {browse && listed.length > 0 && (
        <DiscoveryCollections
          events={listed}
          now={now}
          onView={history.record}
        />
      )}
      {!empty && (
        <div className="programme-heading">
          <h2>{viewingRecent ? 'Recently viewed' : 'Upcoming events'}</h2>
          {!favouritesOnly && history.ids.length > 0 && (
            <div className="actions">
              {recent.length > 0 && (
                <button
                  className="button button-secondary"
                  aria-pressed={viewingRecent}
                  onClick={() => setShowHistory(!viewingRecent)}
                >
                  Recently viewed
                </button>
              )}
              <button
                className="button button-secondary"
                onClick={() => {
                  history.clear();
                  setShowHistory(false);
                }}
              >
                Clear viewing history
              </button>
            </div>
          )}
          {refreshButton}
        </div>
      )}
      {!parsed.success ? null : events.isPending ? (
        searching ? (
          <SearchResultsSkeleton />
        ) : (
          <EventsPageSkeleton message="Loading events…" />
        )
      ) : events.isError ? (
        <LoadError
          message={
            searching
              ? 'We could not search events.'
              : 'We could not load events.'
          }
          retry={() => void events.refetch()}
        />
      ) : events.data.events.length ? (
        browse ? (
          <Collection
            title="Upcoming Live Experiences"
            description="Browse performances in date order."
          >
            {cards}
          </Collection>
        ) : (
          <div className="event-grid">{cards}</div>
        )
      ) : (
        <section
          className="featured-event programme-empty"
          aria-labelledby="empty-programme-title"
        >
          <img className="featured-art" src="/programme/theatre.jpg" alt="" />
          <div className="featured-content">
            <h2 className="feature-title" id="empty-programme-title">
              {favouritesOnly
                ? 'No upcoming favourites'
                : searching
                  ? 'No matching events'
                  : 'No upcoming events'}
            </h2>
            <p>
              {favouritesOnly
                ? 'Save an event using its heart button to find it here.'
                : searching
                  ? 'Try another name or date, or browse the full programme.'
                  : 'Check for new dates as organisers publish their next performances.'}
            </p>
            <div className="actions">
              {refreshButton}
              {searching && (
                <Link
                  className="button button-secondary"
                  onClick={() => rememberCity('')}
                  to={choosingEvent ? '/book' : '/events'}
                >
                  Browse all events
                </Link>
              )}
            </div>
          </div>
        </section>
      )}
    </section>
  );
}
