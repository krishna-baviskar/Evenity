import type { EventDetails } from '@evenity/contracts';
import {
  ArrowRight,
  CalendarDays,
  MapPin,
  RefreshCw,
  Search,
  Ticket,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import { useAuth } from '../../auth/session.tsx';
import { BrandLoadingIndicator } from '../loading/BrandLoadingIndicator.tsx';
import { EventPosterSkeleton } from '../loading/LoadingSkeletons.tsx';
import { eventAvailability } from '../../events/availability.ts';
import { eventArtwork } from '../../events/event-artwork.ts';
import { formatInr } from '../../lib/money.ts';
import { Time, useStartClock } from '../../lib/time.tsx';
import {
  deduplicatePreviewEvents,
  LANDING_PREVIEW_LIMIT,
  selectFeaturedPreviewEvents,
} from './curatePreviewEvents.ts';

export function UpcomingEventsPreview({
  events,
  isLoading,
  isFetching,
  isError,
  onRefresh,
}: {
  readonly events: readonly EventDetails[];
  readonly isLoading: boolean;
  readonly isFetching: boolean;
  readonly isError: boolean;
  readonly onRefresh: () => void;
}) {
  const { session } = useAuth();
  const [queryText, setQueryText] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const now = useStartClock(events.map((e) => e.dateTime));

  const categories = useMemo(() => {
    const distinct = [
      ...new Set(events.map((e) => e.category.trim().toLowerCase())),
    ].filter(Boolean);
    return distinct.sort(
      (a, b) => Number(b === 'cinema') - Number(a === 'cinema'),
    );
  }, [events]);

  const filteredEvents = useMemo(() => {
    const needle = queryText.trim().toLowerCase();
    if (!needle && selectedCategory === 'all') {
      return selectFeaturedPreviewEvents(events, now);
    }

    const deduplicated = deduplicatePreviewEvents(events, now);
    return deduplicated
      .filter((ev) => {
        if (
          selectedCategory !== 'all' &&
          ev.category.trim().toLowerCase() !== selectedCategory
        ) {
          return false;
        }
        if (!needle) return true;
        const haystack =
          `${ev.name} ${ev.venue} ${ev.city ?? ''} ${ev.eventCode} ${ev.category}`.toLowerCase();
        return haystack.includes(needle);
      })
      .slice(0, LANDING_PREVIEW_LIMIT);
  }, [events, now, queryText, selectedCategory]);

  return (
    <section
      id="upcoming-events"
      className="ev-section ev-live-events-section"
      aria-labelledby="ev-live-events-heading"
    >
      <div className="ev-container">
        <div className="ev-section-head-split">
          <div className="ev-section-header">
            <p className="ev-eyebrow">PUBLISHED PROGRAMME</p>
            <h2 id="ev-live-events-heading" className="ev-section-title">
              The next unforgettable{' '}
              <span className="ev-gold-accent">moment.</span>
            </h2>
            <p className="ev-section-lead">
              Browse live upcoming events published by administrators.{' '}
              {session
                ? `Signed in as ${session.user.name} — select Book tickets to reserve immediately.`
                : 'Select Book tickets on any event to sign in or create your account and complete your reservation.'}
            </p>
          </div>

          <button
            type="button"
            className="ev-btn ev-btn-secondary ev-btn-compact"
            disabled={isFetching}
            onClick={onRefresh}
          >
            {isFetching ? (
              <BrandLoadingIndicator message="Refreshing events…" />
            ) : (
              <>
                <RefreshCw size={15} aria-hidden="true" />
                Refresh events
              </>
            )}
          </button>
        </div>

        <div
          className="ev-events-filter-bar"
          role="search"
          aria-label="Filter published events"
        >
          <div className="ev-events-search-box">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search published events by name, venue, city or code…"
              aria-label="Search published events"
            />
          </div>

          {categories.length > 0 && (
            <div
              className="ev-events-category-pills"
              role="group"
              aria-label="Filter by category"
            >
              <button
                type="button"
                aria-pressed={selectedCategory === 'all'}
                className={
                  selectedCategory === 'all'
                    ? 'ev-seat-pill ev-seat-pill-active'
                    : 'ev-seat-pill'
                }
                onClick={() => setSelectedCategory('all')}
              >
                All ({events.length})
              </button>
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={selectedCategory === cat}
                  className={
                    selectedCategory === cat
                      ? 'ev-seat-pill ev-seat-pill-active'
                      : 'ev-seat-pill'
                  }
                  onClick={() => setSelectedCategory(cat)}
                >
                  {cat.charAt(0).toUpperCase() + cat.slice(1)}
                </button>
              ))}
            </div>
          )}
        </div>

        {isLoading ? (
          <div className="ev-events-empty-box" role="status" aria-busy="true">
            <BrandLoadingIndicator message="Loading published events…" />
            <div style={{ width: '100%', marginTop: '0.75rem' }}>
              <EventPosterSkeleton count={3} />
            </div>
          </div>
        ) : isError ? (
          <div className="ev-events-empty-box" role="alert">
            <p>Could not load published events right now.</p>
            <button
              type="button"
              className="ev-btn ev-btn-secondary ev-btn-compact"
              onClick={onRefresh}
            >
              Try again
            </button>
          </div>
        ) : filteredEvents.length === 0 ? (
          <div className="ev-events-empty-box">
            <Ticket size={22} aria-hidden="true" />
            <h3>
              {events.length === 0
                ? 'No upcoming published events yet'
                : 'No matching published events'}
            </h3>
            <p>
              {events.length === 0
                ? 'Events published by administrators appear here automatically with live seat availability.'
                : 'Adjust your search or category filter to view other published events.'}
            </p>
          </div>
        ) : (
          <div className="ev-published-events-grid">
            {filteredEvents.map((event) => {
              const unavailableReason = eventAvailability(event, now);
              const bookedCount = Math.max(
                0,
                event.totalCapacity - event.seatsAvailable,
              );
              return (
                <article
                  key={event.id}
                  className="ev-published-event-card"
                  aria-label={event.name}
                >
                  <div
                    className="ev-published-card-media"
                    data-category={event.category}
                  >
                    <img
                      src={event.posterUrl || eventArtwork(event.category)}
                      alt=""
                      aria-hidden="true"
                      loading="lazy"
                    />
                    <div
                      className="ev-category-media-scrim"
                      aria-hidden="true"
                    />
                    <span className="ev-published-cat-pill">
                      {event.category}
                    </span>
                    <span className="ev-published-code-pill">
                      {event.eventCode}
                    </span>
                  </div>

                  <div className="ev-published-card-body">
                    <h3 className="ev-published-card-title">{event.name}</h3>

                    <p className="ev-published-meta-line">
                      <MapPin size={15} aria-hidden="true" />
                      <span>
                        {event.venue}
                        {event.city ? ` · ${event.city}` : ''}
                      </span>
                    </p>

                    <p className="ev-published-meta-line">
                      <CalendarDays size={15} aria-hidden="true" />
                      <Time value={event.dateTime} />
                    </p>

                    <div className="ev-published-seat-row">
                      <span className="ev-published-availability">
                        {unavailableReason ??
                          `${event.seatsAvailable} seats available`}
                      </span>
                      <span className="ev-published-booked-count">
                        {bookedCount > 0
                          ? `${bookedCount} booked`
                          : event.bookingMode === 'ASSIGNED_SEATING'
                            ? 'Assigned seating'
                            : 'General admission'}
                      </span>
                    </div>

                    <div className="ev-published-card-footer">
                      <strong className="ev-published-price">
                        {formatInr(event.ticketPriceMinor)}
                      </strong>

                      <div className="ev-published-card-actions">
                        {unavailableReason ? (
                          <button
                            type="button"
                            className="ev-btn ev-btn-primary ev-btn-compact"
                            disabled
                          >
                            {unavailableReason}
                          </button>
                        ) : (
                          <Link
                            to={`/book/${event.id}`}
                            className="ev-btn ev-btn-primary ev-btn-compact"
                            aria-label={`Book tickets for ${event.name}`}
                          >
                            Book tickets
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <div className="ev-published-more-wrap">
          <Link to="/events" className="ev-btn ev-btn-primary ev-show-more-btn">
            <span>Show More Events</span>
            <ArrowRight size={16} aria-hidden="true" className="ev-btn-arrow" />
          </Link>
        </div>
      </div>
    </section>
  );
}
