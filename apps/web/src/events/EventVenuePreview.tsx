import type { EventDetails } from '@evenity/contracts';
import { useMemo } from 'react';
import { AuditoriumPreview } from '../admin/AuditoriumPreview.tsx';
import '../admin/event-editor.css';
import '../spatial/cinema/cinema.css';
import { useOptionalAccountApi } from '../auth/session.tsx';
import { publishedLayout } from '../spatial/published-layout.ts';
import { LoadError, Skeleton } from '../ui/feedback.tsx';
import { useEventSeatMap } from './queries.ts';

export default function EventVenuePreview({ event }: { event: EventDetails }) {
  const api = useOptionalAccountApi();
  const map = useEventSeatMap(api, event.id, true);
  const saved = useMemo(() => {
    if (!map.data || map.data.eventId !== event.id || !map.data.venueLayout)
      return;
    const preview = publishedLayout(event, map.data);
    if (
      map.data.bookingMode === 'ASSIGNED_SEATING' &&
      (preview.layout.seats.length !== map.data.seats.length ||
        !map.data.seats.every((s) => preview.layout.seatsById.has(s.seatId)))
    )
      return;
    return preview;
  }, [event, map.data]);
  if (map.isPending) return <Skeleton message="Loading venue layout…" />;
  if (map.isError)
    return (
      <LoadError
        message="Could not load the venue layout."
        retry={() => void map.refetch()}
      />
    );
  if (!saved)
    return (
      <p role="status">
        A published seating plan is unavailable for this event.
      </p>
    );
  return (
    <div className="discovery-venue">
      <AuditoriumPreview
        layout={saved.layout}
        name={event.name}
        venue={event.venue}
        unavailable={saved.unavailableSeatIds}
        capacity={event.totalCapacity}
        publishedCapacity={undefined}
      />
    </div>
  );
}
