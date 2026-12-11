import type { EventDetails } from '@evenity/contracts';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

import { useAccountApi } from '../auth/session.tsx';
import { discoveryEvents } from '../events/queries.ts';
import { formatInr } from '../lib/money.ts';
import { Time, useStartClock } from '../lib/time.tsx';
import { EmptyState, LoadError, Notice, Skeleton } from '../ui/feedback.tsx';

function EventInventory({ events }: { events: EventDetails[] }) {
  return (
    <div
      className="table-scroll"
      role="region"
      aria-label="Event management"
      tabIndex={0}
    >
      <table className="event-table">
        <caption>Upcoming event inventory</caption>
        <thead>
          <tr>
            <th scope="col">Event</th>
            <th scope="col">Schedule</th>
            <th scope="col">Price</th>
            <th scope="col">Capacity</th>
            <th scope="col">Available</th>
            <th scope="col">Reserved</th>
            <th scope="col">Actions</th>
          </tr>
        </thead>
        <tbody>
          {events.map((event) => (
            <tr key={event.id}>
              <th scope="row">
                <strong>{event.name}</strong>
                <small>
                  {event.venue} · {event.eventCode}
                </small>
              </th>
              <td>
                <Time value={event.dateTime} />
              </td>
              <td>{formatInr(event.ticketPriceMinor)}</td>
              <td>{event.totalCapacity}</td>
              <td>{event.seatsAvailable}</td>
              <td>{event.totalCapacity - event.seatsAvailable}</td>
              <td>
                <Link
                  className="button button-secondary button-small"
                  to={'/admin/events/' + event.id + '/edit'}
                >
                  Edit
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function AdminEventsPage() {
  const api = useAccountApi();
  const events = useQuery(discoveryEvents(api));
  const location = useLocation();
  const all = events.data?.events ?? [];
  const now = useStartClock(all.map((event) => event.dateTime));
  const upcoming = all.filter((event) => Date.parse(event.dateTime) > now);
  const seatTotal = upcoming.reduce(
    (sum, event) => sum + BigInt(event.seatsAvailable),
    0n,
  );
  const reserved = upcoming.reduce(
    (sum, event) => sum + BigInt(event.totalCapacity - event.seatsAvailable),
    0n,
  );
  const change = location.state?.eventChange;

  return (
    <section className="page-stack">
      <header className="page-heading page-heading-split">
        <div>
          <p className="eyebrow">Event administration</p>
          <h1>Command centre</h1>
          <p>Manage upcoming active events and their ticket inventory.</p>
        </div>
        <Link className="button" to="/admin/events/new">
          <Plus size={18} aria-hidden="true" /> Create event
        </Link>
      </header>
      {change &&
        typeof change.name === 'string' &&
        (change.type === 'created' || change.type === 'updated') && (
          <Notice>
            {change.name} was {change.type}.
            {change.upcoming === false &&
              ' Events that have started do not appear in this view.'}
          </Notice>
        )}
      {events.isPending ? (
        <Skeleton message="Loading event inventory…" />
      ) : events.isError ? (
        <LoadError
          message="We could not load event inventory."
          retry={() => void events.refetch()}
        />
      ) : (
        <>
          <dl className="stat-grid">
            <div>
              <dt>Upcoming events</dt>
              <dd>{upcoming.length}</dd>
            </div>
            <div>
              <dt>Available seats</dt>
              <dd>{seatTotal.toLocaleString('en-IN')}</dd>
            </div>
            <div>
              <dt>Reserved seats</dt>
              <dd>{reserved.toLocaleString('en-IN')}</dd>
            </div>
          </dl>
          {upcoming.length ? (
            <EventInventory events={upcoming} />
          ) : (
            <EmptyState title="No upcoming events to manage">
              Create an event to make it available in discovery.
            </EmptyState>
          )}
        </>
      )}
    </section>
  );
}
