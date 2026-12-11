import { useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { z } from 'zod';

import { useAccountApi } from '../auth/session.tsx';
import { useStartClock } from '../lib/time.tsx';
import { EmptyState, LoadError, Skeleton } from '../ui/feedback.tsx';
import { EventCard } from './EventCard.tsx';
import { FeaturedEvents } from './FeaturedEvents.tsx';
import { SearchForm } from './SearchForm.tsx';
import { discoveryEvents } from './queries.ts';
import { readFilters, searchFilters } from './search-input.ts';

export default function EventsPage() {
  const api = useAccountApi();
  const [params, setParams] = useSearchParams();
  const filters = readFilters(params);
  const searching = Object.keys(filters).length > 0;
  const parsed = searchFilters.safeParse(filters);
  const catalogue = useQuery({
    ...discoveryEvents(api),
    enabled: parsed.success,
  });
  const matches = useQuery({
    ...discoveryEvents(
      api,
      searching && parsed.success ? parsed.data : undefined,
    ),
    enabled: parsed.success && searching,
  });
  const events = searching ? matches : catalogue;
  const categories = [
    ...new Set(catalogue.data?.events.map((event) => event.category)),
  ];
  const now = useStartClock(
    events.data?.events.map((event) => event.dateTime) ?? [],
  );

  return (
    <section className="page-stack programme">
      <div className="programme-intro">
        <header className="page-heading">
          <h1>Events</h1>
          <p>Discover and book live experiences.</p>
        </header>
        <SearchForm
          values={filters}
          urlErrors={
            parsed.success ? {} : z.flattenError(parsed.error).fieldErrors
          }
          apply={(values) => {
            const next = new URLSearchParams(values);
            if (next.toString() === params.toString()) void events.refetch();
            else setParams(next);
          }}
        />
      </div>
      {categories.length > 0 && (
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
      {parsed.success && events.isSuccess && events.data.events.length > 0 && (
        <FeaturedEvents events={events.data.events} now={now} />
      )}
      <div className="programme-heading">
        <h2>Upcoming events</h2>
        <button
          className="refresh-events"
          aria-label="Refresh events"
          title="Refresh events"
          disabled={events.isFetching || !parsed.success}
          onClick={() => {
            void catalogue.refetch();
            if (searching) void matches.refetch();
          }}
        >
          <RefreshCw size={16} />
          <span>Refresh events</span>
        </button>
      </div>
      {!parsed.success ? null : events.isPending ? (
        <Skeleton
          message={searching ? 'Searching events…' : 'Loading events…'}
        />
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
        <div className="event-grid">
          {events.data.events.map((event) => (
            <EventCard key={event.id} event={event} now={now} />
          ))}
        </div>
      ) : (
        <EmptyState
          title={searching ? 'No matching events' : 'No upcoming events'}
        >
          {searching
            ? 'Adjust your filters to broaden the search.'
            : 'Check back for new events.'}
        </EmptyState>
      )}
    </section>
  );
}
