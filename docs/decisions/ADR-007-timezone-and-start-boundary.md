# ADR-007 · Timezone and start-time eligibility

**Status** Event discovery and timestamp validation implemented in Phase 3, booking eligibility in Phase 4, and cancellation eligibility in Phase 5.

Require seconds, an explicit timezone offset and at most three fractional digits on input. Store UTC instants with millisecond precision and return UTC ISO 8601 values. The resulting UTC year must be 0001–9999. Administrators can create or reschedule historical events. Discovery compares against a single clock sample and requires a strictly later start. Clients will label the display timezone.

The PDF prohibits booking events that have passed, says the frontend disables booking once an event starts, and allows cancellation only before start. Booking samples an injectable clock after obtaining the event lock and uses that instant for `booked_at`. Cancellation samples it after obtaining both locks and uses that instant for `cancelled_at`. Both require `starts_at` to be strictly later than the sample. A successful reschedule changes the start for later transactions. PostgreSQL contention tests advance the clock while a request is waiting and verify a conflict at the boundary. Seat replenishment accepts any active event. [Booking tests](../../apps/api/tests/bookings.db.test.ts) · [Cancellation tests](../../apps/api/tests/booking-cancellation.db.test.ts)
