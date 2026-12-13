import { LOADING_MESSAGES } from '../../lib/loading/index.ts';
import '../../styles/loading.css';
import { useAppearance } from '../../ui/Appearance.tsx';
import { BrandLoadingIndicator } from './BrandLoadingIndicator.tsx';

export function EventHeroSkeleton() {
  const { light } = useAppearance();
  return (
    <div
      className="ev-skeleton-surface ev-skeleton-hero"
      data-theme={light ? 'light' : 'dark'}
      aria-hidden="true"
    >
      <div className="ev-skeleton-line" style={{ width: '9rem' }} />
      <div
        className="ev-skeleton-line"
        style={{ width: 'min(26rem, 85%)', height: '2rem' }}
      />
      <div className="ev-skeleton-line" style={{ width: 'min(18rem, 70%)' }} />
    </div>
  );
}

export function SpotlightCardSkeleton() {
  const { light } = useAppearance();
  return (
    <div
      className="ev-skeleton-surface"
      data-theme={light ? 'light' : 'dark'}
      style={{ padding: '1.25rem', display: 'grid', gap: '0.65rem' }}
      aria-hidden="true"
    >
      <div className="ev-skeleton-line" style={{ width: '40%' }} />
      <div
        className="ev-skeleton-line"
        style={{ width: '75%', height: '1.3rem' }}
      />
      <div className="ev-skeleton-line" style={{ width: '55%' }} />
    </div>
  );
}

export function EventPosterSkeleton({
  count = 6,
}: {
  readonly count?: number;
}) {
  const { light } = useAppearance();
  return (
    <div
      className="ev-skeleton-poster-grid"
      data-theme={light ? 'light' : 'dark'}
      aria-hidden="true"
    >
      {Array.from({ length: count }, (_, idx) => (
        <div key={idx} className="ev-skeleton-surface ev-skeleton-poster" />
      ))}
    </div>
  );
}

export function EventsPageSkeleton({
  message = LOADING_MESSAGES.discovery.events,
}: {
  readonly message?: string;
}) {
  const { light } = useAppearance();
  return (
    <section
      data-testid="route-fallback-events"
      data-theme={light ? 'light' : 'dark'}
      aria-busy="true"
      aria-label={message}
      className="ev-route-stage"
    >
      <p className="visually-hidden" role="status" aria-live="polite">
        {message}
      </p>
      <div style={{ marginBottom: '0.85rem' }}>
        <BrandLoadingIndicator message={message} light={light} />
      </div>
      <EventHeroSkeleton />
      <div style={{ marginBottom: '1.5rem' }}>
        <SpotlightCardSkeleton />
      </div>
      <EventPosterSkeleton count={4} />
    </section>
  );
}

export function SearchResultsSkeleton({
  count = 4,
}: {
  readonly count?: number;
}) {
  const { light } = useAppearance();
  return (
    <div
      data-testid="search-results-skeleton"
      data-theme={light ? 'light' : 'dark'}
      aria-busy="true"
      style={{ display: 'grid', gap: '0.75rem', marginTop: '0.75rem' }}
    >
      <BrandLoadingIndicator
        message={LOADING_MESSAGES.discovery.search}
        light={light}
      />
      <EventPosterSkeleton count={count} />
    </div>
  );
}

export function TicketWalletSkeleton({
  count = 3,
}: {
  readonly count?: number;
}) {
  const { light } = useAppearance();
  return (
    <section
      data-testid="route-fallback-wallet"
      data-theme={light ? 'light' : 'dark'}
      aria-busy="true"
      aria-label="Loading ticket wallet"
      className="ev-route-stage"
    >
      <p className="visually-hidden" role="status" aria-live="polite">
        Loading your bookings…
      </p>
      <div style={{ marginBottom: '1rem' }}>
        <BrandLoadingIndicator message="Loading your bookings…" light={light} />
      </div>
      <div className="ev-skeleton-wallet-list">
        {Array.from({ length: count }, (_, idx) => (
          <div
            key={idx}
            className="ev-skeleton-surface ev-skeleton-ticket-card"
          >
            <div style={{ display: 'grid', gap: '0.55rem' }}>
              <div
                className="ev-skeleton-line"
                style={{ width: '48%', height: '1.25rem' }}
              />
              <div className="ev-skeleton-line" style={{ width: '65%' }} />
              <div className="ev-skeleton-line" style={{ width: '35%' }} />
            </div>
            <div
              className="ev-skeleton-line"
              style={{
                width: '5.5rem',
                height: '2.1rem',
                borderRadius: '0.55rem',
              }}
            />
          </div>
        ))}
      </div>
    </section>
  );
}

export function AdminInventorySkeleton({
  count = 4,
}: {
  readonly count?: number;
}) {
  const { light } = useAppearance();
  return (
    <div
      className="ev-skeleton-wallet-list"
      data-theme={light ? 'light' : 'dark'}
      aria-busy="true"
    >
      {Array.from({ length: count }, (_, idx) => (
        <SpotlightCardSkeleton key={idx} />
      ))}
    </div>
  );
}
