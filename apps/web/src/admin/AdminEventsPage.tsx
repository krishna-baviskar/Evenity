import type { EventDetails } from '@evenity/contracts';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';

import { useAccountApi } from '../auth/session.tsx';
import { discoveryEvents } from '../events/queries.ts';
import { formatInr } from '../lib/money.ts';
import { Time, useStartClock } from '../lib/time.tsx';
import {
  EmptyState,
  ErrorMessage,
  LoadError,
  Notice,
  Skeleton,
} from '../ui/feedback.tsx';
import { Button } from '../ui/forms.tsx';
import {
  EventActionDialog,
  type ActionFeedback,
  type EventAction,
} from './EventActionDialog.tsx';

function EventInventory({
  events,
  manage,
}: {
  events: EventDetails[];
  manage(kind: EventAction, event: EventDetails): void;
}) {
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
              <td className="table-actions">
                <Link
                  className="button button-secondary button-small"
                  to={'/admin/events/' + event.id + '/edit'}
                >
                  Edit
                </Link>
                <Button
                  className="button-secondary button-small"
                  onClick={() => manage('add', event)}
                >
                  Add seats
                </Button>
                <Button
                  className="button-text button-small"
                  onClick={() => manage('delete', event)}
                >
                  Delete
                </Button>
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
  const [selection, setSelection] = useState<{
    kind: EventAction;
    event: EventDetails;
  }>();
  const [feedback, setFeedback] = useState<ActionFeedback>();
  const heading = useRef<HTMLHeadingElement>(null);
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
    <section className="page-stack" data-scene="command-centre">
      <header className="page-heading page-heading-split">
        <div>
          <p className="eyebrow">Event administration</p>
          <h1 ref={heading} tabIndex={-1}>
            Command centre
          </h1>
          <p>Manage upcoming active events and their ticket inventory.</p>
        </div>
        <Link className="button" to="/admin/events/new">
          <Plus size={18} aria-hidden="true" /> Create event
        </Link>
      </header>
      {feedback?.tone === 'success' && <Notice>{feedback.text}</Notice>}
      {feedback?.tone === 'error' && (
        <ErrorMessage>{feedback.text}</ErrorMessage>
      )}
      {!feedback &&
        change &&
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
            <EventInventory
              events={upcoming}
              manage={(kind, event) => setSelection({ kind, event })}
            />
          ) : (
            <EmptyState title="No upcoming events to manage">
              Create an event to make it available in discovery.
            </EmptyState>
          )}
        </>
      )}
      {selection && (
        <EventActionDialog
          action={selection.kind}
          event={
            all.find((event) => event.id === selection.event.id) ??
            selection.event
          }
          close={() => setSelection(undefined)}
          complete={(outcome) => {
            setFeedback(outcome);
            setSelection(undefined);
          }}
          fallbackFocus={heading}
        />
      )}
    </section>
  );
}
