import type {
  CommercialOrderSummary,
  CouponSummary,
  EventDetails,
  FoodProductSummary,
  SeatHoldDetails,
} from '@evenity/contracts';
import { useQueryClient } from '@tanstack/react-query';
import {
  Check,
  Clock,
  CreditCard,
  Minus,
  Plus,
  Popcorn,
  Tag,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useAccountApi } from '../auth/session.tsx';
import { BrandLoadingIndicator } from '../components/loading/BrandLoadingIndicator.tsx';
import { LoadingProgress } from '../components/loading/LoadingProgress.tsx';
import { ApiError } from '../lib/http.ts';
import { formatInr } from '../lib/money.ts';
import { refreshQueries } from '../lib/server-state.ts';
import { Dialog } from '../ui/Dialog.tsx';
import {
  authorizeSandboxPayment,
  createCommercialOrder,
  createHoldRequest,
  listCoupons,
  listFoodProducts,
  previewCouponRequest,
  releaseHoldRequest,
  verifySandboxPayment,
} from './commerce-api.ts';

function formatCountdown(expiresAt: string, nowMs: number): string {
  const remainingSec = Math.max(
    0,
    Math.floor((Date.parse(expiresAt) - nowMs) / 1000),
  );
  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function CommercialCheckoutDialog({
  event,
  tickets,
  seatIds,
  onCompleted,
  dismiss,
}: {
  event: EventDetails;
  tickets: number;
  seatIds?: readonly string[] | undefined;
  onCompleted(): void;
  dismiss(): void;
}) {
  const api = useAccountApi();
  const client = useQueryClient();
  const navigate = useNavigate();

  const [step, setStep] = useState<
    'holding' | 'addons' | 'review' | 'payment' | 'done'
  >('holding');
  const [hold, setHold] = useState<SeatHoldDetails>();
  const [products, setProducts] = useState<FoodProductSummary[]>([]);
  const [coupons, setCoupons] = useState<CouponSummary[]>([]);
  const [addonQty, setAddonQty] = useState<Record<string, number>>({});
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountMinor: bigint;
  }>();
  const [paymentMode, setPaymentMode] = useState<
    'SANDBOX_PAYMENT' | 'RESERVATION_ONLY'
  >('SANDBOX_PAYMENT');
  const [order, setOrder] = useState<CommercialOrderSummary>();
  const [paymentId, setPaymentId] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [txStage, setTxStage] = useState<
    'creating' | 'authorizing' | 'verifying' | 'reconciling' | null
  >(null);
  const [error, setError] = useState<string>();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [idempotencyKey] = useState(
    () =>
      `chk-${event.id.slice(0, 8)}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  );

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const seatKey = seatIds?.join('\0') ?? '';

  useEffect(() => {
    let cancelled = false;
    const requestedSeats = seatKey ? seatKey.split('\0') : undefined;
    setBusy(true);
    setError(undefined);

    void Promise.all([
      api.call((token) =>
        createHoldRequest(token, event.id, tickets, requestedSeats),
      ),
      api
        .call((token) => listFoodProducts(token, event.id))
        .catch(() => ({ products: [] })),
      api.call((token) => listCoupons(token)).catch(() => ({ coupons: [] })),
    ])
      .then(([holdRes, foodRes, couponRes]) => {
        if (cancelled) return;
        setHold(holdRes.hold);
        setProducts(foodRes.products.filter((p) => p.stockAvailable > 0));
        setCoupons(
          couponRes.coupons.filter(
            (c) =>
              (!c.eventId || c.eventId === event.id) &&
              (!c.category || c.category === event.category.toLowerCase()),
          ),
        );
        setStep(
          foodRes.products.some((p) => p.stockAvailable > 0)
            ? 'addons'
            : 'review',
        );
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(
          err instanceof ApiError && err.code === 'SEAT_UNAVAILABLE'
            ? 'One or more seats were just held or booked by another guest.'
            : 'Could not lock seats for checkout. Try again.',
        );
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });

    return () => {
      cancelled = true;
    };
  }, [api, event.category, event.id, seatKey, tickets]);

  async function cancelAndRelease() {
    if (hold && hold.status === 'ACTIVE' && step !== 'done') {
      try {
        await api.call((token) => releaseHoldRequest(token, hold.id));
      } catch {
        /* Expiration will clean up if network fails. */
      }
    }
    dismiss();
  }

  const ticketSubtotalMinor = BigInt(hold?.totalTicketPriceMinor ?? '0');
  const addonSubtotalMinor = products.reduce(
    (sum, p) => sum + BigInt(p.priceMinor) * BigInt(addonQty[p.id] ?? 0),
    0n,
  );
  const grossSubtotalMinor = ticketSubtotalMinor + addonSubtotalMinor;
  const discountMinor =
    appliedCoupon && appliedCoupon.discountMinor <= grossSubtotalMinor
      ? appliedCoupon.discountMinor
      : 0n;
  const payableMinor = grossSubtotalMinor - discountMinor;

  async function applyCoupon(codeToApply: string) {
    const clean = codeToApply.trim().toUpperCase();
    if (!clean) return;
    setBusy(true);
    setError(undefined);
    try {
      const preview = await api.call((token) =>
        previewCouponRequest(
          token,
          clean,
          event.id,
          Number(grossSubtotalMinor),
        ),
      );
      setAppliedCoupon({
        code: preview.coupon.code,
        discountMinor: BigInt(preview.discountMinor),
      });
      setCouponInput(preview.coupon.code);
    } catch {
      setAppliedCoupon(undefined);
      setError('Coupon is invalid, expired, or below minimum order value.');
    } finally {
      setBusy(false);
    }
  }

  async function submitOrder() {
    if (!hold) return;
    setBusy(true);
    setTxStage('creating');
    setError(undefined);
    try {
      const addons = Object.entries(addonQty)
        .filter(([, q]) => q > 0)
        .map(([productId, quantity]) => ({ productId, quantity }));

      const created = await api.call((token) =>
        createCommercialOrder(token, {
          eventId: event.id,
          holdId: hold.id,
          idempotencyKey,
          paymentMode,
          ...(appliedCoupon ? { couponCode: appliedCoupon.code } : {}),
          addons,
        }),
      );
      setOrder(created.order);
      if (created.order.status === 'CONFIRMED' || !created.payment) {
        setTxStage('reconciling');
        await refreshQueries(client, api, 'bookings');
        onCompleted();
        setStep('done');
        return;
      }
      setPaymentId(created.payment.id);
      setStep('payment');
    } catch (err) {
      setError(
        err instanceof ApiError && err.code === 'HOLD_EXPIRED'
          ? 'Your 5-minute seat hold expired. Please re-select your seats.'
          : err instanceof ApiError && err.code === 'INSUFFICIENT_STOCK'
            ? 'Selected food add-on is out of stock. Adjust quantities and retry.'
            : 'Could not create your order. Please review and try again.',
      );
    } finally {
      setBusy(false);
      setTxStage(null);
    }
  }

  async function completeSandboxPayment() {
    if (!paymentId) return;
    setBusy(true);
    setTxStage('authorizing');
    setError(undefined);
    try {
      const auth = await api.call((token) =>
        authorizeSandboxPayment(token, paymentId),
      );
      setTxStage('verifying');
      const verified = await api.call((token) =>
        verifySandboxPayment(token, {
          paymentId,
          providerPaymentId: auth.providerPaymentId,
          signature: auth.signature,
        }),
      );
      setOrder(verified.order);
      setTxStage('reconciling');
      await refreshQueries(client, api, 'bookings');
      onCompleted();
      if (verified.order.status === 'CONFIRMED') {
        setStep('done');
      } else {
        setError(
          'Seat hold expired before payment settled. Your sandbox payment was automatically refunded.',
        );
      }
    } catch {
      setError('Sandbox payment verification failed. Please retry.');
    } finally {
      setBusy(false);
      setTxStage(null);
    }
  }

  return (
    <Dialog
      title={
        step === 'addons'
          ? 'Make your experience complete'
          : step === 'payment'
            ? 'Sandbox payment checkout'
            : step === 'done'
              ? 'Order & tickets confirmed'
              : 'Commercial checkout'
      }
      description={
        <>
          <strong>{event.name}</strong> · {event.venue}
        </>
      }
      busy={busy}
      dismiss={() => void cancelAndRelease()}
    >
      {hold && step !== 'done' && (
        <div className="commercial-hold-banner" role="status">
          <Clock size={14} />
          <span>
            Seats held for{' '}
            <strong>{formatCountdown(hold.expiresAt, nowMs)}</strong>
          </span>
        </div>
      )}

      {error && <p role="alert">{error}</p>}

      {step === 'holding' && !error && (
        <p role="status">Securing your temporary seat hold…</p>
      )}

      {step === 'addons' && (
        <div className="commercial-stage">
          <div className="commercial-addons-list">
            {products.map((product) => {
              const qty = addonQty[product.id] ?? 0;
              return (
                <div key={product.id} className="commercial-addon-card">
                  <div>
                    <strong>{product.name}</strong>
                    <small>
                      {product.category} · {formatInr(product.priceMinor)} ·{' '}
                      {product.stockAvailable} left
                    </small>
                  </div>
                  <div className="cin-stepper">
                    <button
                      type="button"
                      aria-label={'Remove ' + product.name}
                      disabled={qty <= 0}
                      onClick={() =>
                        setAddonQty((prev) => ({
                          ...prev,
                          [product.id]: Math.max(0, qty - 1),
                        }))
                      }
                    >
                      <Minus size={13} />
                    </button>
                    <span>{qty}</span>
                    <button
                      type="button"
                      aria-label={'Add ' + product.name}
                      disabled={qty >= product.stockAvailable}
                      onClick={() =>
                        setAddonQty((prev) => ({
                          ...prev,
                          [product.id]: Math.min(
                            product.stockAvailable,
                            qty + 1,
                          ),
                        }))
                      }
                    >
                      <Plus size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="actions">
            <button
              type="button"
              className="cin-primary"
              onClick={() => setStep('review')}
            >
              <Popcorn size={15} />
              Continue ({formatInr(grossSubtotalMinor)})
            </button>
            <button
              type="button"
              className="cin-secondary"
              onClick={() => {
                setAddonQty({});
                setStep('review');
              }}
            >
              Skip add-ons
            </button>
          </div>
        </div>
      )}

      {step === 'review' && hold && (
        <div className="commercial-stage">
          <div className="commercial-coupon-box">
            <label className="cin-list-label">
              Promo code
              <div className="commercial-coupon-row">
                <input
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.currentTarget.value)}
                  placeholder="Enter coupon code"
                />
                {appliedCoupon ? (
                  <button
                    type="button"
                    className="cin-secondary"
                    onClick={() => {
                      setAppliedCoupon(undefined);
                      setCouponInput('');
                    }}
                  >
                    Remove
                  </button>
                ) : (
                  <button
                    type="button"
                    className="cin-secondary"
                    disabled={busy || !couponInput.trim()}
                    onClick={() => void applyCoupon(couponInput)}
                  >
                    <Tag size={13} /> Apply
                  </button>
                )}
              </div>
            </label>
            {coupons.length > 0 && !appliedCoupon && (
              <div className="commercial-offer-chips">
                {coupons.slice(0, 3).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className="inline-stage-btn"
                    onClick={() => void applyCoupon(c.code)}
                  >
                    {c.code} · {c.title}
                  </button>
                ))}
              </div>
            )}
          </div>

          <dl className="cin-facts">
            <div>
              <dt>
                Tickets ({tickets}
                {seatIds?.length ? ' · ' + seatIds.join(', ') : ''})
              </dt>
              <dd>{formatInr(ticketSubtotalMinor)}</dd>
            </div>
            {addonSubtotalMinor > 0n && (
              <div>
                <dt>Food & beverages</dt>
                <dd>{formatInr(addonSubtotalMinor)}</dd>
              </div>
            )}
            {discountMinor > 0n && (
              <div>
                <dt>Promo ({appliedCoupon?.code})</dt>
                <dd>−{formatInr(discountMinor)}</dd>
              </div>
            )}
            <div className="cin-total">
              <dt>Payable amount</dt>
              <dd>{formatInr(payableMinor)}</dd>
            </div>
          </dl>

          <label className="cin-list-label">
            Checkout mode
            <select
              value={paymentMode}
              onChange={(e) =>
                setPaymentMode(
                  e.currentTarget.value as
                    'SANDBOX_PAYMENT' | 'RESERVATION_ONLY',
                )
              }
            >
              <option value="SANDBOX_PAYMENT">
                Sandbox Test Payment (Razorpay Test Adapter — No Real Charge)
              </option>
              <option value="RESERVATION_ONLY">
                Direct Reservation Only (No Payment Step)
              </option>
            </select>
          </label>

          <div className="actions">
            <button
              type="button"
              className="cin-primary"
              disabled={busy}
              onClick={() => void submitOrder()}
            >
              {busy
                ? 'Creating order…'
                : paymentMode === 'SANDBOX_PAYMENT'
                  ? 'Proceed to Sandbox Payment'
                  : 'Confirm Reservation'}
            </button>
            {products.length > 0 && (
              <button
                type="button"
                className="cin-secondary"
                disabled={busy}
                onClick={() => setStep('addons')}
              >
                Edit add-ons
              </button>
            )}
          </div>
        </div>
      )}

      {step === 'payment' && order && (
        <div className="commercial-stage">
          <p>
            <strong>Sandbox Test Mode</strong> — No real card or bank charge is
            made. Cryptographic HMAC-SHA256 verification confirms your digital
            pass.
          </p>
          <dl className="cin-facts">
            <div>
              <dt>Authoritative total</dt>
              <dd>{formatInr(order.finalTotalMinor)}</dd>
            </div>
          </dl>
          <button
            type="button"
            className="cin-primary"
            disabled={busy}
            onClick={() => void completeSandboxPayment()}
          >
            <CreditCard size={15} />
            {busy
              ? 'Verifying sandbox payment…'
              : `Authorize Sandbox Payment (${formatInr(order.finalTotalMinor)})`}
          </button>
        </div>
      )}

      {busy && txStage && (
        <div
          className="ev-transaction-overlay"
          data-testid="commercial-tx-progress"
          role="status"
          aria-live="polite"
        >
          <BrandLoadingIndicator
            message={
              txStage === 'creating'
                ? 'Creating reservation order…'
                : txStage === 'authorizing'
                  ? 'Authorizing sandbox test payment…'
                  : txStage === 'verifying'
                    ? 'Verifying cryptographic signature…'
                    : 'Confirming booking status…'
            }
          />
          <LoadingProgress
            message={
              txStage === 'creating'
                ? 'Creating reservation order…'
                : txStage === 'authorizing'
                  ? 'Authorizing payment'
                  : txStage === 'verifying'
                    ? 'Issuing demonstration passes'
                    : 'Finalizing wallet record'
            }
            progress={
              txStage === 'authorizing'
                ? 40
                : txStage === 'verifying'
                  ? 80
                  : txStage === 'reconciling'
                    ? 95
                    : null
            }
            compact
            announce={false}
          />
        </div>
      )}

      {step === 'done' && order && (
        <div className="commercial-stage">
          <p>
            <Check size={16} /> Your order and digital passes are confirmed!
          </p>
          <dl className="cin-facts">
            <div>
              <dt>Booking reference</dt>
              <dd>{order.bookingId}</dd>
            </div>
            <div>
              <dt>Total settled</dt>
              <dd>{formatInr(order.finalTotalMinor)}</dd>
            </div>
          </dl>
          <button
            type="button"
            className="cin-primary"
            onClick={() => navigate('/bookings')}
          >
            Open Ticket Wallet
          </button>
        </div>
      )}

      {step !== 'done' && (
        <button
          type="button"
          className="cin-secondary"
          disabled={busy}
          onClick={() => void cancelAndRelease()}
        >
          Cancel & release hold <X size={14} />
        </button>
      )}
    </Dialog>
  );
}
