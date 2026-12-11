import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { z } from 'zod';

import { useAccountApi, useAuth } from '../auth/session.tsx';
import { useStartClock } from '../lib/time.tsx';
import { EmptyState, LoadError, Skeleton } from '../ui/feedback.tsx';
import { EventCard } from './EventCard.tsx';
import { SearchForm } from './SearchForm.tsx';
import { discoveryEvents } from './queries.ts';
import { readFilters, searchFilters } from './search-input.ts';

export default function EventsPage() {
  const { session } = useAuth();
  const api = useAccountApi();
  const [params, setParams] = useSearchParams();
  const filters = readFilters(params);
  const searching = Object.keys(filters).length > 0;
  const parsed = searchFilters.safeParse(filters);
  const events = useQuery({
    ...discoveryEvents(
      api,
      searching && parsed.success ? parsed.data : undefined,
    ),
    enabled: parsed.success,
  });
  const now = useStartClock(
    events.data?.events.map((event) => event.dateTime) ?? [],
  );

  return (
    <section className="page-stack">
      <header className="page-heading">
        <p className="eyebrow">Welcome, {session?.user.name}</p>
        <h1>Upcoming events</h1>
        <p>Find your next live experience.</p>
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
