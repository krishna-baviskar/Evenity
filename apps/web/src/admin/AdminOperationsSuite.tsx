import type { EventDetails } from '@evenity/contracts';
import {
  BarChart3,
  ClipboardList,
  Download,
  Popcorn,
  QrCode,
  ReceiptText,
  ShieldAlert,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { z } from 'zod';

import { useAccountApi } from '../auth/session.tsx';
import { ApiError, request } from '../lib/http.ts';
import { formatInr } from '../lib/money.ts';
import { Time } from '../lib/time.tsx';

type AdminTab =
  'inventory' | 'checkin' | 'commerce' | 'bookings' | 'analytics' | 'audit';

const checkInStatsSchema = z.object({
  confirmedTickets: z.int(),
  checkedInTickets: z.int(),
  remainingTickets: z.int(),
  checkInPercentage: z.number(),
  recentScans: z.array(
    z.object({
      id: z.uuid(),
      ticketCode: z.string(),
      seatId: z.string().nullable(),
      eventName: z.string(),
      outcome: z.string(),
      scannedAt: z.iso.datetime(),
    }),
  ),
});

const adminBookingsSchema = z.object({
  bookings: z.array(
    z.object({
      id: z.uuid(),
      eventName: z.string(),
      eventCode: z.string(),
      venue: z.string(),
      dateTime: z.iso.datetime(),
      tickets: z.int(),
      seatIds: z.array(z.string()),
      reservationAmountMinor: z.string(),
      paymentStatus: z.string(),
      paidTotalMinor: z.string().nullable(),
      status: z.string(),
      checkedInCount: z.int(),
    }),
  ),
});

const analyticsSchema = z.object({
  summary: z.object({
    publishedUpcomingEvents: z.int(),
    totalEvents: z.int(),
    confirmedBookings: z.int(),
    confirmedTickets: z.int(),
    cancelledBookings: z.int(),
    heldSeats: z.int(),
    checkedInTickets: z.int(),
    checkInPercentage: z.number(),
  }),
  financials: z.object({
    reservationValueMinor: z.string(),
    grossCapturedMinor: z.string(),
    refundedMinor: z.string(),
    netCapturedMinor: z.string(),
  }),
  events: z.array(
    z.object({
      id: z.uuid(),
      eventCode: z.string(),
      name: z.string(),
      category: z.string(),
      venue: z.string(),
      totalCapacity: z.int(),
      seatsAvailable: z.int(),
      reservedSeats: z.int(),
      occupancyPercentage: z.number(),
    }),
  ),
});

const auditSchema = z.object({
  logs: z.array(
    z.object({
      id: z.uuid(),
      actorName: z.string(),
      action: z.string(),
      entityType: z.string(),
      entityId: z.string(),
      outcome: z.string(),
      createdAt: z.iso.datetime(),
    }),
  ),
});

export function AdminOperationsSuite({
  selectedEvent,
}: {
  selectedEvent: EventDetails | undefined;
}) {
  const api = useAccountApi();
  const [tab, setTab] = useState<AdminTab>('inventory');

  // Check-in state
  const [scanInput, setScanInput] = useState('');
  const [scanResult, setScanResult] = useState<string>();
  const [stats, setStats] = useState<z.output<typeof checkInStatsSchema>>();

  // Commerce creation state
  const [foodName, setFoodName] = useState('');
  const [foodPriceRupees, setFoodPriceRupees] = useState('250');
  const [foodStock, setFoodStock] = useState('40');
  const [couponCode, setCouponCode] = useState('');
  const [couponTitle, setCouponTitle] = useState('');
  const [couponPercent, setCouponPercent] = useState('15');
  const [commerceNotice, setCommerceNotice] = useState<string>();

  // Bookings / Analytics / Audit state
  const [bookingQuery, setBookingQuery] = useState('');
  const [bookingsData, setBookingsData] =
    useState<z.output<typeof adminBookingsSchema>>();
  const [analyticsData, setAnalyticsData] =
    useState<z.output<typeof analyticsSchema>>();
  const [auditData, setAuditData] = useState<z.output<typeof auditSchema>>();

  const selectedEventId = selectedEvent?.id;

  useEffect(() => {
    let cancelled = false;
    if (tab === 'checkin') {
      const qs = selectedEventId ? `?eventId=${selectedEventId}` : '';
      void api
        .call((token) =>
          request(`/admin/check-in/stats${qs}`, 200, checkInStatsSchema, {
            token,
          }),
        )
        .then((res) => {
          if (!cancelled) setStats(res);
        })
        .catch(() => undefined);
    } else if (tab === 'bookings') {
      const qs = bookingQuery.trim()
        ? `?q=${encodeURIComponent(bookingQuery.trim())}`
        : '';
      void api
        .call((token) =>
          request(`/admin/bookings${qs}`, 200, adminBookingsSchema, { token }),
        )
        .then((res) => {
          if (!cancelled) setBookingsData(res);
        })
        .catch(() => undefined);
    } else if (tab === 'analytics') {
      void api
        .call((token) =>
          request('/admin/analytics', 200, analyticsSchema, { token }),
        )
        .then((res) => {
          if (!cancelled) setAnalyticsData(res);
        })
        .catch(() => undefined);
    } else if (tab === 'audit') {
      void api
        .call((token) =>
          request('/admin/audit-logs', 200, auditSchema, { token }),
        )
        .then((res) => {
          if (!cancelled) setAuditData(res);
        })
        .catch(() => undefined);
    }
    return () => {
      cancelled = true;
    };
  }, [api, bookingQuery, selectedEventId, tab]);

  async function submitScan(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const raw = scanInput.trim();
    if (!raw) return;
    setScanResult(undefined);
    try {
      const body = raw.startsWith('ev1.')
        ? { qrToken: raw }
        : { ticketCode: raw.toUpperCase() };
      const res = await api.call((token) =>
        request(
          '/admin/check-in/scan',
          200,
          z.object({
            checkIn: z.object({
              ticketCode: z.string(),
              eventName: z.string(),
              seatId: z.string().nullable(),
            }),
          }),
          { token, method: 'POST', body },
        ),
      );
      setScanInput('');
      setScanResult(
        `Accepted: ${res.checkIn.ticketCode} (${res.checkIn.eventName}${res.checkIn.seatId ? ' · Seat ' + res.checkIn.seatId : ''})`,
      );
      const qs = selectedEvent ? `?eventId=${selectedEvent.id}` : '';
      const refreshed = await api.call((token) =>
        request(`/admin/check-in/stats${qs}`, 200, checkInStatsSchema, {
          token,
        }),
      );
      setStats(refreshed);
    } catch (err) {
      setScanResult(
        err instanceof ApiError && err.code === 'TICKET_ALREADY_CHECKED_IN'
          ? 'Rejected: Duplicate scan — ticket already checked in.'
          : 'Rejected: Invalid, cancelled, or unverified ticket token.',
      );
    }
  }

  async function createFoodItem(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!foodName.trim()) return;
    try {
      await api.call((token) =>
        request('/food-products', 201, z.object({ product: z.unknown() }), {
          token,
          method: 'POST',
          body: {
            ...(selectedEvent ? { eventId: selectedEvent.id } : {}),
            name: foodName.trim(),
            category: 'Snacks & Beverages',
            priceMinor: Math.round(Number(foodPriceRupees) * 100),
            stockAvailable: Number(foodStock),
          },
        }),
      );
      setFoodName('');
      setCommerceNotice('Food & beverage product added.');
    } catch {
      setCommerceNotice('Could not create food product. Check inputs.');
    }
  }

  async function createPromoOffer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!couponCode.trim() || !couponTitle.trim()) return;
    try {
      const now = new Date();
      const start = new Date(now.getTime() - 7 * 86400_000);
      const expiry = new Date(now.getTime() + 60 * 86400_000);
      await api.call((token) =>
        request('/coupons', 201, z.object({ coupon: z.unknown() }), {
          token,
          method: 'POST',
          body: {
            code: couponCode.trim().toUpperCase(),
            title: couponTitle.trim(),
            discountType: 'PERCENTAGE',
            discountValue: Number(couponPercent),
            minOrderMinor: 0,
            startsAt: start.toISOString(),
            expiresAt: expiry.toISOString(),
          },
        }),
      );
      setCouponCode('');
      setCouponTitle('');
      setCommerceNotice('Promotional coupon published.');
    } catch {
      setCommerceNotice('Could not publish coupon (code may already exist).');
    }
  }

  async function exportAnalyticsCsv() {
    const base = (import.meta.env.VITE_API_BASE_URL || '/api').replace(
      /\/+$/,
      '',
    );
    const csvText = await api.call(async (token) => {
      const res = await fetch(`${base}/admin/analytics/export.csv`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.text();
    });
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'evenity-analytics.csv';
    document.body.append(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <section
      className="admin-ops-dock"
      aria-label="Command Centre operations suite"
    >
      <div className="category-nav" role="group" aria-label="Admin modules">
        {(
          [
            ['inventory', 'Event Inventory', ClipboardList],
            ['checkin', 'QR Check-in', QrCode],
            ['commerce', 'Food & Offers', Popcorn],
            ['bookings', 'Bookings & Payments', ReceiptText],
            ['analytics', 'Analytics & Reports', BarChart3],
            ['audit', 'Audit Trail', ShieldAlert],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
          >
            <Icon size={13} /> {label}
          </button>
        ))}
      </div>

      {tab === 'checkin' && (
        <div className="admin-module-card">
          <h2>Gate QR & Ticket Verification</h2>
          <form
            className="admin-inline-form"
            onSubmit={(e) => void submitScan(e)}
          >
            <input
              aria-label="Ticket QR token or code"
              value={scanInput}
              onChange={(e) => setScanInput(e.currentTarget.value)}
              placeholder="Paste QR token (ev1....) or ticket code (EVT-...)"
            />
            <button type="submit" className="button">
              Verify & Check in
            </button>
          </form>
          {scanResult && <p role="status">{scanResult}</p>}
          {stats && (
            <dl className="admin-stat-strip">
              <div>
                <dt>Confirmed passes</dt>
                <dd>{stats.confirmedTickets}</dd>
              </div>
              <div>
                <dt>Checked in</dt>
                <dd>{stats.checkedInTickets}</dd>
              </div>
              <div>
                <dt>Remaining</dt>
                <dd>{stats.remainingTickets}</dd>
              </div>
              <div>
                <dt>Attendance</dt>
                <dd>{stats.checkInPercentage}%</dd>
              </div>
            </dl>
          )}
        </div>
      )}

      {tab === 'commerce' && (
        <div className="admin-module-grid">
          <form
            className="admin-module-card"
            onSubmit={(e) => void createFoodItem(e)}
          >
            <h2>
              Add Food & Beverage
              {selectedEvent ? ` · ${selectedEvent.name}` : ''}
            </h2>
            <input
              aria-label="Product name"
              value={foodName}
              onChange={(e) => setFoodName(e.currentTarget.value)}
              placeholder="e.g. Caramel Popcorn Combo"
            />
            <div className="admin-inline-form">
              <input
                aria-label="Price in rupees"
                value={foodPriceRupees}
                onChange={(e) => setFoodPriceRupees(e.currentTarget.value)}
                placeholder="Price (₹)"
              />
              <input
                aria-label="Stock quantity"
                value={foodStock}
                onChange={(e) => setFoodStock(e.currentTarget.value)}
                placeholder="Stock"
              />
              <button type="submit" className="button">
                Save item
              </button>
            </div>
          </form>

          <form
            className="admin-module-card"
            onSubmit={(e) => void createPromoOffer(e)}
          >
            <h2>Publish Promotional Offer</h2>
            <div className="admin-inline-form">
              <input
                aria-label="Coupon code"
                value={couponCode}
                onChange={(e) => setCouponCode(e.currentTarget.value)}
                placeholder="Code (e.g. PREMIERE15)"
              />
              <input
                aria-label="Discount percent"
                value={couponPercent}
                onChange={(e) => setCouponPercent(e.currentTarget.value)}
                placeholder="% off"
              />
            </div>
            <div className="admin-inline-form">
              <input
                aria-label="Offer title"
                value={couponTitle}
                onChange={(e) => setCouponTitle(e.currentTarget.value)}
                placeholder="Offer headline"
              />
              <button type="submit" className="button">
                Publish offer
              </button>
            </div>
          </form>
          {commerceNotice && <p role="status">{commerceNotice}</p>}
        </div>
      )}

      {tab === 'bookings' && (
        <div className="admin-module-card">
          <div className="admin-inline-form">
            <h2>Bookings & Payment Ledger</h2>
            <input
              aria-label="Search bookings"
              value={bookingQuery}
              onChange={(e) => setBookingQuery(e.currentTarget.value)}
              placeholder="Search booking UUID, ticket code or event…"
            />
          </div>
          {bookingsData && (
            <div className="table-scroll">
              <table className="event-table">
                <thead>
                  <tr>
                    <th>Reference</th>
                    <th>Event</th>
                    <th>Seats / Qty</th>
                    <th>Reservation Value</th>
                    <th>Payment</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {bookingsData.bookings.map((b) => (
                    <tr key={b.id}>
                      <td>
                        <code>{b.id.slice(0, 8)}</code>
                      </td>
                      <td>{b.eventName}</td>
                      <td>
                        {b.seatIds.length ? b.seatIds.join(', ') : b.tickets}
                      </td>
                      <td>{formatInr(b.reservationAmountMinor)}</td>
                      <td>
                        {b.paymentStatus}
                        {b.paidTotalMinor
                          ? ` (${formatInr(b.paidTotalMinor)})`
                          : ''}
                      </td>
                      <td>
                        {b.status}
                        {b.checkedInCount > 0
                          ? ` · ${b.checkedInCount} checked in`
                          : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'analytics' && analyticsData && (
        <div className="admin-module-card">
          <div className="admin-inline-form">
            <h2>Platform Financial & Attendance Analytics</h2>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => void exportAnalyticsCsv()}
            >
              <Download size={14} /> Export CSV
            </button>
          </div>
          <dl className="admin-stat-strip">
            <div>
              <dt>Reservation Value</dt>
              <dd>
                {formatInr(analyticsData.financials.reservationValueMinor)}
              </dd>
            </div>
            <div>
              <dt>Gross Captured Payments</dt>
              <dd>{formatInr(analyticsData.financials.grossCapturedMinor)}</dd>
            </div>
            <div>
              <dt>Refunded</dt>
              <dd>{formatInr(analyticsData.financials.refundedMinor)}</dd>
            </div>
            <div>
              <dt>Net Captured Revenue</dt>
              <dd>{formatInr(analyticsData.financials.netCapturedMinor)}</dd>
            </div>
            <div>
              <dt>Active Seat Holds</dt>
              <dd>{analyticsData.summary.heldSeats}</dd>
            </div>
            <div>
              <dt>Check-in Rate</dt>
              <dd>{analyticsData.summary.checkInPercentage}%</dd>
            </div>
          </dl>
        </div>
      )}

      {tab === 'audit' && auditData && (
        <div className="admin-module-card">
          <h2>Administrative Audit Trail</h2>
          {auditData.logs.length === 0 ? (
            <p>No administrative audit events recorded yet.</p>
          ) : (
            <div className="table-scroll">
              <table className="event-table">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Actor</th>
                    <th>Action</th>
                    <th>Entity</th>
                    <th>Outcome</th>
                  </tr>
                </thead>
                <tbody>
                  {auditData.logs.map((log) => (
                    <tr key={log.id}>
                      <td>
                        <Time value={log.createdAt} />
                      </td>
                      <td>{log.actorName}</td>
                      <td>
                        <code>{log.action}</code>
                      </td>
                      <td>
                        {log.entityType} ·{' '}
                        <code>{log.entityId.slice(0, 8)}</code>
                      </td>
                      <td>{log.outcome}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
