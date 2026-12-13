import type { EventDetails } from '@evenity/contracts';
import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { List, Plus, RefreshCw } from 'lucide-react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';

import { useAccountApi } from '../auth/session.tsx';
import { BrandLoadingIndicator } from '../components/loading/BrandLoadingIndicator.tsx';
import { CommandCentreLoader } from '../components/loading/CommandCentreLoader.tsx';
import { managedEvents } from '../events/queries.ts';
import { LOADING_MESSAGES } from '../lib/loading/index.ts';
import { formatInr } from '../lib/money.ts';
import { Time, useStartClock } from '../lib/time.tsx';
import { ErrorMessage, LoadError, Notice } from '../ui/feedback.tsx';
import { Button } from '../ui/forms.tsx';
import { AdminOperationsSuite } from './AdminOperationsSuite.tsx';
import { CommandDisplay } from './CommandDisplay.tsx';
import {
  EventActionDialog,
  type ActionFeedback,
  type EventAction,
} from './EventActionDialog.tsx';

function EventInventory({
  events,
  manage,
  title,
  select,
}: {
  events: EventDetails[];
  manage(kind: EventAction, event: EventDetails): void;
  title: string;
  select(id: string): void;
}) {
  return (
    <div className="table-scroll" role="region" aria-label={title} tabIndex={0}>
      <table className="event-table">
        <caption>{title}</caption>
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
                <button
                  className="inventory-select"
                  onClick={() => select(event.id)}
                >
                  {event.name}
                </button>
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
  const events = useQuery(managedEvents(api));
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const [selection, setSelection] = useState<{
    kind: EventAction;
    event: EventDetails;
  }>();
  const [feedback, setFeedback] = useState<ActionFeedback>();
  const heading = useRef<HTMLHeadingElement>(null);
  const all = events.data?.events ?? [];
  const now = useStartClock(all.map((event) => event.dateTime));
  const upcoming = all.filter((event) => Date.parse(event.dateTime) > now);
  const historical = all
    .filter((event) => Date.parse(event.dateTime) <= now)
    .reverse();
  const selected =
    all.find((event) => event.id === params.get('event')) ??
    upcoming[0] ??
    historical[0];
  const programme =
    selected && historical.some((event) => event.id === selected.id)
      ? historical
      : upcoming;
  const select = (id: string) => setParams({ event: id }, { replace: true });
  const manage = (kind: EventAction, event: EventDetails) =>
    setSelection({ kind, event });
  const change = location.state?.eventChange;

  return (
    <section className="page-stack command-centre" data-scene="command-centre">
      <header className="page-heading command-heading">
        <div>
          <p className="eyebrow">Event administration</p>
          <h1 ref={heading} tabIndex={-1}>
            Command <span>centre</span>
          </h1>
        </div>
        <nav className="command-actions" aria-label="Event operations">
          {all.length > 0 && (
            <a className="button button-secondary" href="#managed-inventory">
              <List size={16} />
              All events
            </a>
          )}
          <button
            className="button button-secondary"
            disabled={events.isFetching}
            onClick={() => void events.refetch()}
          >
            {events.isFetching && !events.isPending ? (
              <BrandLoadingIndicator message="Refreshing inventory…" />
            ) : (
              <>
                <RefreshCw size={16} />
                Refresh inventory
              </>
            )}
          </button>
          <Link className="button" to="/admin/events/new">
            <Plus size={17} />
            Create event
          </Link>
        </nav>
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
          </Notice>
        )}
      {events.isPending ? (
        <CommandCentreLoader
          message={LOADING_MESSAGES.auth.adminInit}
          stage={LOADING_MESSAGES.auth.adminInventory}
        />
      ) : events.isError ? (
        <LoadError
          message="We could not load event inventory."
          retry={() => void events.refetch()}
        />
      ) : (
        <>
          <CommandDisplay
            upcoming={upcoming}
            programme={programme}
            selected={selected}
            select={select}
            manage={manage}
          />
          <AdminOperationsSuite selectedEvent={selected} />
          {all.length > 0 && (
            <div id="managed-inventory" className="managed-inventory">
              {upcoming.length > 0 && (
                <EventInventory
                  title="Upcoming event inventory"
                  events={upcoming}
                  manage={manage}
                  select={select}
                />
              )}
              {historical.length > 0 && (
                <EventInventory
                  title="Historical events"
                  events={historical}
                  manage={manage}
                  select={select}
                />
              )}
            </div>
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
