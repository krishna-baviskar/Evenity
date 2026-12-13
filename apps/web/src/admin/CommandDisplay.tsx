import type { EventDetails } from '@evenity/contracts';
import {
  Armchair,
  Box,
  CalendarDays,
  ChartColumn,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Pencil,
  Ticket,
  Trash2,
  UsersRound,
} from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { Dialog } from '../ui/Dialog.tsx';
import { Link } from 'react-router-dom';

import { eventArtwork } from '../events/event-artwork.ts';
import { formatInr } from '../lib/money.ts';
import { Time } from '../lib/time.tsx';
import { InlineVenueStage3D } from '../spatial/InlineVenueStage3D.tsx';
import type { EventAction } from './EventActionDialog.tsx';

const EventVenuePreview = lazy(() => import('../events/EventVenuePreview.tsx'));

export function CommandDisplay({
  upcoming,
  programme,
  selected,
  select,
  manage,
}: {
  upcoming: EventDetails[];
  programme: EventDetails[];
  selected: EventDetails | undefined;
  select(id: string): void;
  manage(action: EventAction, event: EventDetails): void;
}) {
  const [inspecting, setInspecting] = useState<string>();
  const [liveStage, setLiveStage] = useState(false);
  const capacity = upcoming.reduce(
    (sum, event) => sum + BigInt(event.totalCapacity),
    0n,
  );
  const available = upcoming.reduce(
    (sum, event) => sum + BigInt(event.seatsAvailable),
    0n,
  );
  const reserved = capacity - available;
  const occupancy = capacity
    ? Number((reserved * 1000n + capacity / 2n) / capacity) / 10 + '%'
    : '—';
  const index = programme.findIndex((event) => event.id === selected?.id);
  const previous = programme.at(index - 1);
  const next = programme[(index + 1) % programme.length];
  const show = (event: EventDetails, position: 'left' | 'centre' | 'right') => (
    <button
      className={'display-card display-' + position}
      key={event.id}
      aria-pressed={selected?.id === event.id}
      onClick={() => select(event.id)}
    >
      <img src={eventArtwork(event.category)} alt="" />
      <span className="display-category">{event.category}</span>
      <strong>{event.name}</strong>
      <small>{event.venue}</small>
    </button>
  );
  return (
    <>
      <section className="command-metrics" aria-label="Upcoming inventory">
        <dl>
          {(
            [
              [
                CalendarDays,
                'Upcoming events',
                upcoming.length.toLocaleString('en-IN'),
              ],
              [Armchair, 'Total capacity', capacity.toLocaleString('en-IN')],
              [Ticket, 'Available seats', available.toLocaleString('en-IN')],
              [UsersRound, 'Reserved seats', reserved.toLocaleString('en-IN')],
              [ChartColumn, 'Occupancy', occupancy],
            ] as const
          ).map(([Icon, label, value]) => (
            <div key={label}>
              <Icon aria-hidden="true" />
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <div className="command-deck">
        <div className="control-room">
          {selected && (
            <div className="control-room-head">
              <span className="control-room-kicker">
                Spatial Command Chamber
              </span>
              <button
                type="button"
                className="inline-stage-btn"
                aria-pressed={liveStage}
                onClick={() => setLiveStage((v) => !v)}
              >
                <Box size={13} />
                {liveStage ? 'Hide 3D hall' : 'Live 3D hall'}
              </button>
            </div>
          )}
          {selected ? (
            <div
              className="display-gallery"
              aria-label="Event selection"
              role="group"
            >
              {programme.length > 1 && previous && (
                <button
                  className="round-control prev"
                  aria-label="Previous event"
                  onClick={() => select(previous.id)}
                >
                  <ChevronLeft />
                </button>
              )}
              <div className="display-cards">
                {programme.length > 2 && previous && show(previous, 'left')}
                {show(selected, 'centre')}
                {programme.length > 1 && next && show(next, 'right')}
              </div>
              {programme.length > 1 && next && (
                <button
                  className="round-control next"
                  aria-label="Next event"
                  onClick={() => select(next.id)}
                >
                  <ChevronRight />
                </button>
              )}
            </div>
          ) : (
            <div className="empty-programme">
              <h2>No events to manage</h2>
              <p>Publish your first event to open bookings.</p>
            </div>
          )}
          {selected && liveStage ? (
            <div className="command-live-stage">
              <InlineVenueStage3D key={selected.id} event={selected} compact />
            </div>
          ) : (
            <img
              className="operations-console"
              src="/programme/operations-console.png"
              alt=""
            />
          )}
        </div>
        {selected && (
          <aside className="command-selection" aria-label="Selected event">
            <div className="selection-status">
              <span>Selected event</span>
              <small>
                {upcoming.some((event) => event.id === selected.id)
                  ? 'Upcoming'
                  : 'Historical'}
              </small>
            </div>
            <div className="selection-identity">
              <img src={eventArtwork(selected.category)} alt="" />
              <div>
                <p className="display-category">{selected.category}</p>
                <h2>{selected.name}</h2>
                <small>{selected.eventCode}</small>
              </div>
            </div>
            <p className="event-line">
              <CalendarDays size={16} />
              <Time value={selected.dateTime} />
            </p>
            <p className="event-line">
              <MapPin size={16} />
              {selected.venue}
            </p>
            <dl className="selection-facts">
              <div>
                <dt>Capacity</dt>
                <dd>{selected.totalCapacity.toLocaleString('en-IN')}</dd>
              </div>
              <div>
                <dt>Available seats</dt>
                <dd>{selected.seatsAvailable.toLocaleString('en-IN')}</dd>
              </div>
              <div>
                <dt>Reserved seats</dt>
                <dd>
                  {(
                    selected.totalCapacity - selected.seatsAvailable
                  ).toLocaleString('en-IN')}
                </dd>
              </div>
              <div>
                <dt>Ticket price</dt>
                <dd>{formatInr(selected.ticketPriceMinor)}</dd>
              </div>
              <div>
                <dt>Reservation mode</dt>
                <dd>
                  {selected.bookingMode === 'ASSIGNED_SEATING'
                    ? 'Assigned seating'
                    : 'General admission'}
                </dd>
              </div>
            </dl>
            <div className="selection-actions">
              <Link
                className="button"
                to={'/admin/events/' + selected.id + '/edit'}
              >
                <Pencil size={15} />
                Edit event
              </Link>
              <button
                className="button button-secondary"
                onClick={() => manage('add', selected)}
              >
                <Armchair size={16} />
                Manage seats
              </button>
              <button
                className="button button-secondary selection-wide"
                onClick={() => setInspecting(selected.id)}
              >
                <Box size={16} /> Preview venue
              </button>
              {inspecting === selected.id && (
                <Dialog
                  title={selected.name}
                  description={selected.venue}
                  busy={false}
                  dismiss={() => setInspecting(undefined)}
                >
                  <Suspense
                    fallback={<p role="status">Loading venue layout...</p>}
                  >
                    <EventVenuePreview event={selected} />
                  </Suspense>
                  <button
                    className="button button-secondary"
                    data-initial-focus
                    onClick={() => setInspecting(undefined)}
                  >
                    Close
                  </button>
                </Dialog>
              )}
              <button
                className="selection-delete"
                onClick={() => manage('delete', selected)}
              >
                <Trash2 size={14} />
                Delete event
              </button>
            </div>
          </aside>
        )}
      </div>
    </>
  );
}
