import type {
  EventCreationInput,
  EventDetails,
  EventResponse,
  EventUpdateInput,
} from '@evenity/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { z } from 'zod';

import { useAccountApi } from '../auth/session.tsx';
import { useEventDetails } from '../events/queries.ts';
import { ApiError, outcomeUncertain } from '../lib/http.ts';
import { asRupeeInput } from '../lib/money.ts';
import { refreshQueries } from '../lib/server-state.ts';
import {
  AdminVenueBuilder,
  type buildCustomVenueConfiguration,
} from '../spatial/AdminVenueBuilder.tsx';
import { localToUtc, Time, timeZone, toLocalInput } from '../lib/time.tsx';
import {
  EmptyState,
  ErrorMessage,
  LoadError,
  Notice,
  Skeleton,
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
    return <Skeleton message="Loading event details…" />;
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
  const [venueDraft, setVenueDraft] =
    useState<ReturnType<typeof buildCustomVenueConfiguration>>();
  const [capacity, setCapacity] = useState('');
  const assigned = venueDraft?.payload.bookingMode === 'ASSIGNED_SEATING';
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

    if (original) {
      const parsed = editableEvent.safeParse(input);
      if (!parsed.success) return reportInvalid(form, parsed.error);
      const body: EventUpdateInput = changedEventFields(original, parsed.data);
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
          ...(venueDraft && { venueConfiguration: venueDraft.payload }),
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
        setFields({ eventCode: ['This event code is already in use.'] });
        setError('Choose a unique event code.');
        focusField(form, 'eventCode');
      } else {
        setError(editorError(cause));
      }
    } finally {
      locked.current = false;
      if (mounted.current) setPending(false);
    }
  }

  function reportInvalid(form: HTMLFormElement, error: z.ZodError) {
    setFields(z.flattenError(error).fieldErrors);
    setError('Check the highlighted event details.');
    focusField(form, error.issues[0]?.path[0]?.toString());
  }

  return (
    <section className="page-stack editor">
      <Link className="back-link" to="/admin/events">
        ← Back to event management
      </Link>
      <header className="page-heading">
        <h1>{original ? 'Edit event' : 'Create event'}</h1>
        <p>
          {original
            ? 'Changes apply to discovery and future bookings.'
            : 'Publish an event to the Evenity discovery list.'}
        </p>
      </header>
      <form className="form-panel form-stack" noValidate onSubmit={submit}>
        <div className="editor-grid">
          <Input
            name="name"
            label="Event name"
            required
            defaultValue={original?.name}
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
            error={fields.venue?.[0]}
          />
          <Input
            name="category"
            label="Category"
            required
            defaultValue={original?.category}
            error={fields.category?.[0]}
          />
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
            defaultValue={original && asRupeeInput(original.ticketPriceMinor)}
            error={fields.ticketPriceMinor?.[0]}
          />
          {!original && (
            <Input
              name="seatsAvailable"
              label="Available seats"
              inputMode="numeric"
              value={assigned ? String(venueDraft.generatedSeats) : capacity}
              readOnly={assigned}
              onChange={(change) => setCapacity(change.currentTarget.value)}
              {...(assigned && {
                hint: 'Calculated from your assigned seating layout.',
              })}
              required
              error={fields.seatsAvailable?.[0]}
            />
          )}
        </div>
        {schedule && (
          <p className="schedule-summary">
            <Time value={schedule} /> ·{' '}
            {Date.parse(schedule) > Date.now()
              ? 'Upcoming in customer discovery'
              : 'Historical event in Command centre'}
          </p>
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
      </form>
      <AdminVenueBuilder
        existingEventId={original?.id}
        initialCategory={original?.category}
        onDraftChange={setVenueDraft}
      />
    </section>
  );
}
