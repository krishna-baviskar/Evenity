import { useQuery } from '@tanstack/react-query';

import { useAccountApi, useAuth } from '../auth/session.tsx';
import { useStartClock } from '../lib/time.tsx';
import { EmptyState, LoadError, Skeleton } from '../ui/feedback.tsx';
import { EventCard } from './EventCard.tsx';
import { upcomingEvents } from './queries.ts';

export default function EventsPage() {
  const { session } = useAuth();
  const api = useAccountApi();
  const events = useQuery(upcomingEvents(api));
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
      {events.isPending ? (
        <Skeleton message="Loading events…" />
      ) : events.isError ? (
        <LoadError
          message="We could not load events."
          retry={() => void events.refetch()}
        />
      ) : events.data.events.length ? (
        <div className="event-grid">
          {events.data.events.map((event) => (
            <EventCard key={event.id} event={event} now={now} />
          ))}
        </div>
      ) : (
        <EmptyState title="No upcoming events">
          Check back for new events.
        </EmptyState>
      )}
    </section>
  );
}
