import { Star } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { z } from 'zod';

import { useOptionalAccountApi } from '../auth/session.tsx';
import { ApiError, request } from '../lib/http.ts';

const reviewsResponseSchema = z.object({
  eventId: z.uuid(),
  averageRating: z.number().nullable(),
  totalRatings: z.int().min(0),
  reviews: z.array(
    z.object({
      id: z.uuid(),
      authorName: z.string(),
      rating: z.int().min(1).max(5),
      comment: z.string(),
      verifiedBooking: z.boolean(),
      createdAt: z.iso.datetime(),
    }),
  ),
});

export function EventReviewsSection({ eventId }: { eventId: string }) {
  const api = useOptionalAccountApi();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<z.output<typeof reviewsResponseSchema>>();
  const [rating, setRating] = useState('5');
  const [comment, setComment] = useState('');
  const [statusMsg, setStatusMsg] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const loader = api
      ? api.call((token) =>
          request(
            `/events/${encodeURIComponent(eventId)}/reviews`,
            200,
            reviewsResponseSchema,
            { token },
          ),
        )
      : request(
          `/public/events/${encodeURIComponent(eventId)}/reviews`,
          200,
          reviewsResponseSchema,
        );
    void loader
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [api, eventId, open]);

  async function submitReview(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!api || !comment.trim()) return;
    setBusy(true);
    setStatusMsg(undefined);
    try {
      await api.call((token) =>
        request(
          `/events/${encodeURIComponent(eventId)}/reviews`,
          201,
          z.object({ review: z.unknown() }),
          {
            token,
            method: 'POST',
            body: { rating: Number(rating), comment: comment.trim() },
          },
        ),
      );
      setComment('');
      setStatusMsg('Verified review published.');
      const refreshed = await api.call((token) =>
        request(
          `/events/${encodeURIComponent(eventId)}/reviews`,
          200,
          reviewsResponseSchema,
          { token },
        ),
      );
      setData(refreshed);
    } catch (err) {
      setStatusMsg(
        err instanceof ApiError && err.code === 'REVIEW_NOT_ELIGIBLE'
          ? 'Only attendees with a confirmed booking can post a verified review.'
          : err instanceof ApiError && err.code === 'REVIEW_ALREADY_SUBMITTED'
            ? 'You have already submitted a review for this event.'
            : 'Could not submit review right now.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="event-reviews-drawer">
      <button
        type="button"
        className="inline-stage-btn"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <Star size={13} />
        {open ? 'Hide ratings & reviews' : 'Ratings & verified reviews'}
      </button>
      {open && (
        <div className="event-reviews-panel">
          <p className="event-reviews-summary">
            {data
              ? data.averageRating !== null
                ? `★ ${data.averageRating} / 5 (${data.totalRatings} verified ${data.totalRatings === 1 ? 'rating' : 'ratings'})`
                : 'No ratings yet — be the first verified attendee to review.'
              : 'Loading ratings…'}
          </p>
          {data && data.reviews.length > 0 && (
            <ul className="event-reviews-list">
              {data.reviews.slice(0, 4).map((rev) => (
                <li key={rev.id}>
                  <strong>
                    {'★'.repeat(rev.rating)} · {rev.authorName}
                  </strong>{' '}
                  {rev.verifiedBooking && <small>(Verified booking)</small>}
                  <p>{rev.comment}</p>
                </li>
              ))}
            </ul>
          )}
          {api ? (
            <form
              className="event-review-form"
              onSubmit={(e) => void submitReview(e)}
            >
              <label>
                Rating
                <select
                  value={rating}
                  onChange={(e) => setRating(e.currentTarget.value)}
                >
                  <option value="5">5 ★ — Extraordinary</option>
                  <option value="4">4 ★ — Great</option>
                  <option value="3">3 ★ — Good</option>
                  <option value="2">2 ★ — Fair</option>
                  <option value="1">1 ★ — Poor</option>
                </select>
              </label>
              <input
                value={comment}
                onChange={(e) => setComment(e.currentTarget.value)}
                placeholder="Share your experience (requires confirmed booking)"
                maxLength={400}
              />
              <button
                type="submit"
                className="inline-stage-btn"
                disabled={busy || comment.trim().length < 2}
              >
                Post review
              </button>
            </form>
          ) : (
            <p className="event-reviews-summary">
              <Link
                to="/login"
                state={{
                  returnTo: location.pathname + location.search + location.hash,
                }}
              >
                Sign in to share a verified review
              </Link>
            </p>
          )}
          {statusMsg && <p role="status">{statusMsg}</p>}
        </div>
      )}
    </div>
  );
}
