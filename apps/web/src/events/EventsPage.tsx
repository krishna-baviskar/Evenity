import { useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { z } from 'zod';

import { useAccountApi } from '../auth/session.tsx';
import { useStartClock } from '../lib/time.tsx';
import { LoadError, Skeleton } from '../ui/feedback.tsx';
import { EventCard } from './EventCard.tsx';
import { FeaturedEvents } from './FeaturedEvents.tsx';
import { SearchForm } from './SearchForm.tsx';
import { discoveryEvents } from './queries.ts';
import { readFilters, searchFilters } from './search-input.ts';

export default function EventsPage({
  choosingEvent = false,
}: {
  choosingEvent?: boolean;
}) {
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
  const empty =
    parsed.success && events.isSuccess && !events.data.events.length;
  const refreshButton = (
    <button
      type="button"
      className={empty ? 'button' : 'refresh-events'}
      disabled={events.isFetching || !parsed.success}
      onClick={() => {
        void catalogue.refetch();
        if (searching) void matches.refetch();
      }}
    >
      <RefreshCw size={16} aria-hidden="true" />
      <span>Refresh events</span>
    </button>
  );

  return (
    <section className="page-stack programme">
      <div className="programme-intro">
        <header className="page-heading">
          <h1>{choosingEvent ? 'Choose an event' : 'Events'}</h1>
          {!choosingEvent && <p>Discover and book live experiences.</p>}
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
      {!choosingEvent &&
        parsed.success &&
        events.isSuccess &&
        events.data.events.length > 0 && (
          <FeaturedEvents events={events.data.events} now={now} />
        )}
      {!empty && (
        <div className="programme-heading">
          <h2>Upcoming events</h2>
          {refreshButton}
        </div>
      )}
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
        <section
          className="featured-event programme-empty"
          aria-labelledby="empty-programme-title"
        >
          <img className="featured-art" src="/programme/theatre.jpg" alt="" />
          <div className="featured-content">
            <h2 className="feature-title" id="empty-programme-title">
              {searching ? 'No matching events' : 'No upcoming events'}
            </h2>
            <p>
              {searching
                ? 'Try another name or date, or browse the full programme.'
                : 'Check for new dates as organisers publish their next performances.'}
            </p>
            <div className="actions">
              {refreshButton}
              {searching && (
                <Link
                  className="button button-secondary"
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
