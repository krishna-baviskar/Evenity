import { useQuery } from '@tanstack/react-query';
import { Check, Copy, Tag } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router-dom';

import { useAccountApi } from '../auth/session.tsx';
import { formatInr } from '../lib/money.ts';
import { Time } from '../lib/time.tsx';
import { useExperienceMode } from '../spatial/experience-mode.tsx';
import { EmptyState, LoadError, Skeleton } from '../ui/feedback.tsx';
import { listCoupons } from './commerce-api.ts';

const TicketRevealWebglCanvas = lazy(
  () => import('../spatial/TicketRevealWebglCanvas.tsx'),
);

export default function OffersPage() {
  const api = useAccountApi();
  const { mode, webglAvailable, reducedMotion } = useExperienceMode();
  const [copiedCode, setCopiedCode] = useState<string>();

  const offers = useQuery({
    queryKey: ['coupons', api.accountId],
    queryFn: ({ signal }) => api.call((token) => listCoupons(token, signal)),
  });

  const samplePassBooking = {
    id: '00000000-0000-4000-8000-000000000001',
    eventId: '00000000-0000-4000-8000-000000000002',
    tickets: 2,
    unitPriceMinor: 45000,
    totalPriceMinor: '90000',
    currency: 'INR',
    bookedAt: '2026-12-12T12:00:00.000Z',
    status: 'CONFIRMED' as const,
    seatIds: ['PRIME-E7', 'PRIME-E8'],
  };

  return (
    <section className="page-stack" data-scene="offers">
      <header className="page-heading">
        <h1>Offers & Privileges</h1>
        <p>Apply verified promotional codes during commercial checkout.</p>
      </header>

      {mode !== 'classic' && webglAvailable && (
        <section
          className="wallet-pass-showcase"
          aria-label="3D privilege pass preview"
        >
          <div className="wallet-pass-copy">
            <span className="display-category">Evenity Privilege Crest</span>
            <h2>Member Checkout Rewards</h2>
            <p>
              Copy any active code below and apply it in Commercial Checkout
              with optional food & beverage combos.
            </p>
            <div className="actions">
              <Link className="button" to="/events">
                Browse events
              </Link>
            </div>
          </div>
          <div className="wallet-pass-canvas">
            <Suspense
              fallback={
                <p className="inline-venue-status" role="status">
                  Rendering 3D crest…
                </p>
              }
            >
              <TicketRevealWebglCanvas
                booking={samplePassBooking}
                event={{
                  name: 'Evenity Member Privilege',
                  venue: 'All Participating Venues',
                  dateTime: '2027-12-31T18:30:00.000Z',
                }}
                reducedMotion={reducedMotion}
              />
            </Suspense>
          </div>
        </section>
      )}

      {offers.isPending ? (
        <Skeleton message="Loading active offers…" />
      ) : offers.isError ? (
        <LoadError
          message="Could not load promotional offers."
          retry={() => void offers.refetch()}
        />
      ) : offers.data.coupons.length ? (
        <div className="event-grid">
          {offers.data.coupons.map((coupon) => (
            <article key={coupon.id} className="event-card">
              <div className="event-card-body">
                <span className="display-category">
                  <Tag size={12} />{' '}
                  {coupon.discountType === 'PERCENTAGE'
                    ? `${coupon.discountValue}% OFF`
                    : `${formatInr(coupon.discountValue)} OFF`}
                </span>
                <h2>{coupon.title}</h2>
                {coupon.description && (
                  <p className="event-line">{coupon.description}</p>
                )}
                <p className="event-line">
                  Min order {formatInr(coupon.minOrderMinor)}
                  {coupon.maxDiscountMinor
                    ? ` · Up to ${formatInr(coupon.maxDiscountMinor)}`
                    : ''}
                </p>
                <p className="event-availability">
                  Valid until <Time value={coupon.expiresAt} />
                </p>
                <div className="event-card-actions">
                  <code>{coupon.code}</code>
                  <button
                    type="button"
                    className="button button-secondary"
                    onClick={() => {
                      void navigator.clipboard
                        ?.writeText(coupon.code)
                        .then(() => setCopiedCode(coupon.code))
                        .catch(() => undefined);
                    }}
                  >
                    {copiedCode === coupon.code ? (
                      <>
                        <Check size={13} /> Copied
                      </>
                    ) : (
                      <>
                        <Copy size={13} /> Copy {coupon.code}
                      </>
                    )}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState title="No active offers right now">
          Check back before upcoming premieres or{' '}
          <Link to="/events">browse events</Link>.
        </EmptyState>
      )}
    </section>
  );
}
