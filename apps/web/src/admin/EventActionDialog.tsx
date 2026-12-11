import type { EventDetails } from '@evenity/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type FormEvent, type RefObject } from 'react';

import { useAccountApi } from '../auth/session.tsx';
import { discoveryEvents } from '../events/queries.ts';
import { ApiError, outcomeUncertain } from '../lib/http.ts';
import { maxEventInteger, parseWholeNumber } from '../lib/numbers.ts';
import { refreshQueries } from '../lib/server-state.ts';
import { ConfirmationDialog, Dialog } from '../ui/Dialog.tsx';
import { ErrorMessage } from '../ui/feedback.tsx';
import { Button, Input, focusField } from '../ui/forms.tsx';
import { addEventSeats, deleteEvent } from './api.ts';

export type EventAction = 'add' | 'delete';
export type ActionFeedback = { tone: 'success' | 'error'; text: string };

interface EventActionProps {
  action: EventAction;
  event: EventDetails;
  close(): void;
  complete(feedback: ActionFeedback): void;
  fallbackFocus: RefObject<HTMLElement | null>;
}

function rejection(error: unknown) {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'EVENT_HAS_ACTIVE_BOOKINGS':
        return 'Confirmed bookings must be cancelled by their owners before this event can be deleted.';
      case 'INVENTORY_LIMIT_EXCEEDED':
        return 'Adding those seats would exceed the event capacity limit.';
      case 'EVENT_NOT_FOUND':
        return 'The event is no longer available.';
    }
    if (error.status === 403)
      return 'This account does not have permission to manage events.';
    if (error.status === 400)
      return 'The server rejected the inventory request. Check the values and try again.';
  }
  if (outcomeUncertain(error))
    return 'The change could not be confirmed. Check the refreshed inventory before retrying.';
  return 'The event change was rejected. Refresh and try again.';
}

export function EventActionDialog({
  action,
  event,
  close,
  complete,
  fallbackFocus,
}: EventActionProps) {
  const api = useAccountApi();
  const client = useQueryClient();
  const [amount, setAmount] = useState('1');
  const [validation, setValidation] = useState<string>();
  const [pending, setPending] = useState(false);
  const locked = useRef(false);
  const quantity = parseWholeNumber(amount, 1);
  const remaining = maxEventInteger - event.totalCapacity;

  async function run(seats?: number) {
    if (locked.current) return;
    locked.current = true;
    setPending(true);
    try {
      const result =
        seats === undefined
          ? await api.call((token) => deleteEvent(token, event.id))
          : await api.call((token) =>
              addEventSeats(token, event.id, { seats }),
            );
      if (!api.isCurrent()) return;
      const { queryKey } = discoveryEvents(api);
      await client.cancelQueries({ queryKey });
      if (!api.isCurrent()) return;
      client.setQueryData(
        queryKey,
        (previous) =>
          previous && {
            events: result
              ? previous.events.map((row) =>
                  row.id === event.id ? result.event : row,
                )
              : previous.events.filter((row) => row.id !== event.id),
          },
      );
      void refreshQueries(client, api, 'events');
      complete({
        tone: 'success',
        text: result
          ? 'Seats added. ' +
            result.event.seatsAvailable +
            (result.event.seatsAvailable === 1
              ? ' seat is available.'
              : ' seats are available.')
          : event.name + ' was deleted.',
      });
    } catch (error) {
      if (!api.isCurrent()) return;
      void refreshQueries(client, api, 'events');
      complete({ tone: 'error', text: rejection(error) });
    }
  }

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (quantity === undefined || quantity > remaining) {
      setValidation(
        remaining < 1
          ? 'This event is at its capacity limit.'
          : 'Enter a whole number from 1 to ' + remaining + '.',
      );
      focusField(event.currentTarget, 'seats');
      return;
    }
    void run(quantity);
  }

  if (action === 'delete') {
    return (
      <ConfirmationDialog
        title="Delete event?"
        description={
          <>
            <p>
              <strong>{event.name}</strong> will be removed from discovery.
            </p>
            <p>
              Confirmed bookings can prevent deletion. Cancelled tickets remain
              in their owners’ wallets.
            </p>
          </>
        }
        dismissLabel="Keep event"
        confirmLabel="Confirm deletion"
        busyLabel="Deleting event…"
        busy={pending}
        dismiss={close}
        confirm={() => void run()}
        fallbackFocus={fallbackFocus}
      />
    );
  }

  const canPreview = quantity !== undefined && quantity <= remaining;
  return (
    <Dialog
      title="Add seats"
      description={
        <p>
          Increase capacity and availability for <strong>{event.name}</strong>.
        </p>
      }
      busy={pending}
      dismiss={close}
      fallbackFocus={fallbackFocus}
    >
      <dl className="details-grid">
        <div>
          <dt>Current capacity</dt>
          <dd>{event.totalCapacity}</dd>
        </div>
        <div>
          <dt>Currently available</dt>
          <dd>{event.seatsAvailable}</dd>
        </div>
        <div>
          <dt>Reserved</dt>
          <dd>{event.totalCapacity - event.seatsAvailable}</dd>
        </div>
      </dl>
      <form noValidate className="form-stack" onSubmit={add}>
        <Input
          label="Seats to add"
          name="seats"
          inputMode="numeric"
          required
          data-initial-focus
          value={amount}
          disabled={pending}
          error={validation}
          onChange={(change) => {
            setAmount(change.currentTarget.value);
            setValidation(undefined);
          }}
        />
        {validation && <ErrorMessage>Check the number of seats.</ErrorMessage>}
        {canPreview && (
          <p>
            Estimated inventory{' '}
            <strong>
              {event.totalCapacity + quantity} total ·{' '}
              {event.seatsAvailable + quantity} available
            </strong>
          </p>
        )}
        <div className="actions">
          <Button
            className="button-secondary"
            disabled={pending}
            onClick={close}
          >
            Close
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? 'Adding seats…' : 'Confirm seat addition'}
          </Button>
        </div>
        {pending && <p role="status">Waiting for committed inventory.</p>}
      </form>
    </Dialog>
  );
}
