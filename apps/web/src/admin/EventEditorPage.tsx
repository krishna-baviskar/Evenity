import type {
  EventCreationInput,
  EventDetails,
  EventResponse,
  EventUpdateInput,
} from '@evenity/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import {
  ArrowLeft,
  Armchair,
  SlidersHorizontal,
  PanelRightClose,
  PanelRightOpen,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { z } from 'zod';

import { useAccountApi } from '../auth/session.tsx';
import { CommandCentreLoader } from '../components/loading/CommandCentreLoader.tsx';
import { VenueLoadingScreen } from '../components/loading/VenueLoadingScreen.tsx';
import { useEventDetails, useEventSeatMap } from '../events/queries.ts';
import { ApiError, outcomeUncertain } from '../lib/http.ts';
import { LOADING_MESSAGES } from '../lib/loading/index.ts';
import { asRupeeInput } from '../lib/money.ts';
import { refreshQueries } from '../lib/server-state.ts';
import { AdminVenueBuilder } from '../spatial/AdminVenueBuilder.tsx';
import { AuditoriumPreview } from './AuditoriumPreview.tsx';
import {
  editorVenueBase,
  makeVenueDraft,
  type VenueEdits,
} from './venue-draft.ts';
import '../spatial/cinema/cinema.css';
import './event-editor.css';
import { localToUtc, Time, timeZone, toLocalInput } from '../lib/time.tsx';
import {
  EmptyState,
  ErrorMessage,
  LoadError,
  Notice,
} from '../ui/feedback.tsx';
import { Button, Input, focusField } from '../ui/forms.tsx';
import { createEvent, updateEvent } from './api.ts';
import {
  changedEventFields,
  editableEvent,
  eventFormInput,
  newEvent,
} from './event-form.ts';

type Fields = Partial<Record<keyof EventCreationInput, string[]>>;

function editorError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 403)
      return 'This account does not have permission to manage events.';
    if (error.status === 404) return 'This event is no longer available.';
    if (error.status === 400 || error.status === 413)
      return 'The server rejected the event details. Check the fields and shorten any long values.';
  }
  if (outcomeUncertain(error))
    return 'The request could not be confirmed. Check the event list before trying again.';
  return 'The event could not be saved. Please try again.';
}

export default function EventEditorPage() {
  const { id } = useParams();
  return id ? <ExistingEvent key={id} id={id} /> : <EventEditor />;
}

function ExistingEvent({ id }: { id: string }) {
  const api = useAccountApi();
  const result = useEventDetails(api, id, 'managed');

  if (result.isFetching && !result.isFetchedAfterMount)
    return (
      <CommandCentreLoader
        message="Loading Venue Studio…"
        stage={LOADING_MESSAGES.venue.architecture}
      />
    );
  if (result.isError && !result.data)
    return (
      <LoadError
        message="We could not load event details."
        retry={() => void result.refetch()}
      />
    );
  if (!result.data)
    return (
      <section className="page-stack">
        <h1>Event unavailable</h1>
        <EmptyState title="This event is unavailable">
          It may have been removed.{' '}
          <Link to="/admin/events">Back to event management</Link>
        </EmptyState>
      </section>
    );
  return <EventEditor event={result.data} />;
}

function EventEditor({ event }: { event?: EventDetails }) {
  const api = useAccountApi();
  const client = useQueryClient();
  const navigate = useNavigate();
  const [original] = useState(event);
  const [schedule, setSchedule] = useState(original?.dateTime);
  const [fields, setFields] = useState<Fields>({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState(false);
  const [edits, setEdits] = useState<VenueEdits>({});
  const [panel, setPanel] = useState<'details' | 'layout'>('details');
  const [expanded, setExpanded] = useState(true);
  const [name, setName] = useState(original?.name ?? '');
  const [venue, setVenue] = useState(original?.venue ?? '');
  const [category, setCategory] = useState(original?.category ?? '');
  const map = useEventSeatMap(api, original?.id ?? '', Boolean(original));
  const base = useMemo(
    () => editorVenueBase(original, map.data, category, edits.type),
    [original, map.data, category, edits.type],
  );
  const draft = useMemo(() => makeVenueDraft(base, edits), [base, edits]);
  const hasLayoutEdits = Object.keys(edits).length > 0;
  const savedPayload = useMemo(
    () =>
      original && hasLayoutEdits
        ? makeVenueDraft(
            editorVenueBase(original, map.data, original.category),
            {},
          ).payload
        : undefined,
    [original, map.data, hasLayoutEdits],
  );
  const changedLayout =
    hasLayoutEdits &&
    (Boolean(draft.error) ||
      JSON.stringify(savedPayload) !== JSON.stringify(draft.payload));
  const layoutReady =
    !original || (map.data?.eventId === original.id && !map.isError);
  const reserved = useMemo(
    () =>
      new Set(map.data?.seats.filter((s) => !s.available).map((s) => s.seatId)),
    [map.data],
  );
  const [capacity, setCapacity] = useState('');
  const assigned = draft.payload.bookingMode === 'ASSIGNED_SEATING';
  const locked = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current) return;
    setError('');
    setNotice('');
    const form = event.currentTarget;
    const input = eventFormInput(form, original);
    let write: (token: string) => Promise<EventResponse>;
    if ((!original || changedLayout) && (draft.error || !layoutReady)) {
      setPanel('layout');
      setError(
        draft.error ||
          'Reload the saved layout before applying seating changes.',
      );
      return;
    }

    if (original) {
      const parsed = editableEvent.safeParse(input);
      if (!parsed.success) return reportInvalid(form, parsed.error);
      const body: EventUpdateInput = changedEventFields(original, parsed.data);
      if (changedLayout) body.venueConfiguration = draft.payload;
      if (!Object.keys(body).length) {
        setNotice('No event details have changed.');
        return;
      }
      write = (token) => updateEvent(token, original.id, body);
    } else {
      const parsed = newEvent.safeParse(input);
      if (!parsed.success) return reportInvalid(form, parsed.error);
      write = (token) =>
        createEvent(token, {
          ...parsed.data,
          venueConfiguration: draft.payload,
        });
    }

    setFields({});
    locked.current = true;
    setPending(true);
    try {
      const result = await api.call(write);
      if (!api.isCurrent()) return;
      await refreshQueries(client, api, 'bookings');
      if (!api.isCurrent()) return;
      if (mounted.current)
        navigate('/admin/events?event=' + result.event.id, {
          replace: true,
          state: {
            eventChange: {
              id: result.event.id,
              name: result.event.name,
              type: original ? 'updated' : 'created',
            },
          },
        });
    } catch (cause) {
      if (!api.isCurrent() || !mounted.current) return;
      if (cause instanceof ApiError && cause.code === 'EVENT_CODE_CONFLICT') {
        flushSync(() => setPanel('details'));
        setFields({ eventCode: ['This event code is already in use.'] });
        setError('Choose a unique event code.');
        focusField(form, 'eventCode');
      } else if (
        cause instanceof ApiError &&
        cause.code === 'EVENT_HAS_ACTIVE_BOOKINGS'
      ) {
        setError(
          'Confirmed bookings protect this layout. Discard layout changes to save event details.',
        );
      } else {
        setError(editorError(cause));
      }
    } finally {
      locked.current = false;
      if (mounted.current) setPending(false);
    }
  }

  function reportInvalid(form: HTMLFormElement, error: z.ZodError) {
    flushSync(() => setPanel('details'));
    setFields(z.flattenError(error).fieldErrors);
    setError('Check the highlighted event details.');
    focusField(form, error.issues[0]?.path[0]?.toString());
  }

  return (
    <section
      className={original ? 'event-studio' : 'event-studio studio-create'}
      data-expanded={expanded}
    >
      {layoutReady ? (
        <AuditoriumPreview
          immersive={!original}
          layout={draft.layout}
          name={name}
          venue={venue}
          publishedCapacity={original?.totalCapacity}
          unavailable={reserved}
          capacity={
            assigned
              ? draft.seatCount
              : (original?.totalCapacity ??
                (capacity.trim() !== '' &&
                Number.isSafeInteger(Number(capacity)) &&
                Number(capacity) >= 0
                  ? Number(capacity)
                  : undefined))
          }
        />
      ) : (
        <section
          className="studio-preview studio-loading"
          aria-label="Auditorium preview"
        >
          {map.isPending ? (
            <VenueLoadingScreen
              eventTitle={original?.name}
              category={original?.category}
              message="Loading the saved auditorium…"
            />
          ) : (
            <LoadError
              message="Could not load the saved auditorium."
              retry={() => void map.refetch()}
            />
          )}
        </section>
      )}
      {!original && (
        <button
          type="button"
          className="studio-toggle"
          aria-controls="event-editor"
          aria-expanded={expanded}
          aria-label={expanded ? 'Hide event editor' : 'Show event editor'}
          title={expanded ? 'Hide event editor' : 'Show event editor'}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? (
            <PanelRightClose size={19} />
          ) : (
            <>
              <PanelRightOpen size={19} /> Create event
            </>
          )}
        </button>
      )}
      <aside
        id="event-editor"
        hidden={!expanded}
        className="studio-panel"
        aria-label="Event editor"
      >
        <header className="studio-panel-head">
          <Link className="back-link" to="/admin/events">
            <ArrowLeft size={14} /> Command centre
          </Link>
          <h1>{original ? 'Edit event' : 'Create event'}</h1>
        </header>
        <div className="studio-tabs" role="group" aria-label="Editor sections">
          <button
            type="button"
            aria-pressed={panel === 'details'}
            onClick={() => setPanel('details')}
          >
            <SlidersHorizontal size={16} />
            Event details
          </button>
          <button
            type="button"
            aria-pressed={panel === 'layout'}
            onClick={() => setPanel('layout')}
          >
            <Armchair size={16} />
            Seating layout
          </button>
        </div>
        <form className="studio-form" noValidate onSubmit={submit}>
          <div className="studio-form-scroll">
            <div hidden={panel !== 'details'} className="studio-fields">
              <Input
                name="name"
                label="Event name"
                required
                defaultValue={original?.name}
                onChange={(e) => setName(e.currentTarget.value)}
                error={fields.name?.[0]}
              />
              <Input
                name="eventCode"
                label="Event code"
                required
                defaultValue={original?.eventCode}
                error={fields.eventCode?.[0]}
              />
              <Input
                name="venue"
                label="Venue"
                required
                defaultValue={original?.venue}
                onChange={(e) => setVenue(e.currentTarget.value)}
                error={fields.venue?.[0]}
              />
              <Input
                name="category"
                label="Category"
                required
                defaultValue={original?.category}
                onChange={(e) => setCategory(e.currentTarget.value)}
                error={fields.category?.[0]}
              />
              <details className="studio-programme">
                <summary>Programme details</summary>
                <div className="studio-fields">
                  <Input
                    name="city"
                    label="City"
                    maxLength={100}
                    defaultValue={original?.city ?? ''}
                    error={fields.city?.[0]}
                  />
                  <Input
                    name="language"
                    label="Language"
                    maxLength={100}
                    defaultValue={original?.language ?? ''}
                    error={fields.language?.[0]}
                  />
                  <Input
                    name="genre"
                    label="Genre"
                    maxLength={100}
                    defaultValue={original?.genre ?? ''}
                    error={fields.genre?.[0]}
                  />
                  <Input
                    name="performer"
                    label="Performer"
                    maxLength={100}
                    defaultValue={original?.performer ?? ''}
                    error={fields.performer?.[0]}
                  />
                  <Input
                    name="synopsis"
                    label="Synopsis"
                    maxLength={1200}
                    defaultValue={original?.synopsis ?? ''}
                    error={fields.synopsis?.[0]}
                  />
                </div>
              </details>
              <Input
                name="dateTime"
                label="Event date and time"
                type="datetime-local"
                step="any"
                required
                hint={'Local time · ' + timeZone}
                defaultValue={original && toLocalInput(original.dateTime)}
                onChange={(change) =>
                  setSchedule(localToUtc(change.currentTarget.value))
                }
                error={fields.dateTime?.[0]}
              />
              <Input
                name="ticketPriceMinor"
                label="Ticket price (₹)"
                inputMode="decimal"
                required
                defaultValue={
                  original && asRupeeInput(original.ticketPriceMinor)
                }
                error={fields.ticketPriceMinor?.[0]}
              />
              {!original && (
                <Input
                  name="seatsAvailable"
                  label="Available seats"
                  inputMode="numeric"
                  value={assigned ? String(draft.seatCount) : capacity}
                  readOnly={assigned}
                  onChange={(change) => setCapacity(change.currentTarget.value)}
                  {...(assigned && {
                    hint: 'Calculated from your assigned seating layout.',
                  })}
                  required
                  error={fields.seatsAvailable?.[0]}
                />
              )}
              {schedule && (
                <p className="schedule-summary">
                  <Time value={schedule} /> ·{' '}
                  {Date.parse(schedule) > Date.now()
                    ? 'Upcoming in customer discovery'
                    : 'Historical event in Command centre'}
                </p>
              )}
            </div>
            {panel === 'layout' && layoutReady && (
              <>
                {original && (
                  <p className="studio-help">
                    {original.totalCapacity.toLocaleString('en-IN')} published
                    capacity
                    {' · '}
                    {(
                      original.totalCapacity - original.seatsAvailable
                    ).toLocaleString('en-IN')}{' '}
                    reserved
                    {original.totalCapacity > original.seatsAvailable && (
                      <>
                        . Reservations lock the seating layout. To increase
                        capacity, choose <strong>Manage seats</strong> in the{' '}
                        <Link to={'/admin/events?event=' + original.id}>
                          Command centre
                        </Link>
                        .
                      </>
                    )}
                  </p>
                )}
                <AdminVenueBuilder
                  config={draft.config}
                  mode={draft.payload.bookingMode}
                  linkedBanks={base.linkedBanks}
                  edits={edits}
                  change={(next) => {
                    setEdits({
                      ...next,
                      type: next.type ?? base.config.venueType,
                    });
                    setError('');
                  }}
                />
                {original && changedLayout && (
                  <button
                    className="button button-text button-small"
                    type="button"
                    onClick={() => {
                      setEdits({});
                      setError('');
                    }}
                  >
                    Discard layout changes
                  </button>
                )}
              </>
            )}
          </div>
          <footer className="studio-save">
            {panel === 'layout' && draft.error && draft.error !== error && (
              <ErrorMessage>{draft.error}</ErrorMessage>
            )}
            {error && <ErrorMessage>{error}</ErrorMessage>}
            {notice && <Notice>{notice}</Notice>}
            <div className="actions">
              <Button type="submit" disabled={pending}>
                {pending
                  ? original
                    ? 'Saving changes…'
                    : 'Publishing event…'
                  : original
                    ? 'Save changes'
                    : 'Publish event'}
              </Button>
              <Link className="button button-secondary" to="/admin/events">
                Back to events
              </Link>
            </div>
          </footer>
        </form>
      </aside>
    </section>
  );
}
