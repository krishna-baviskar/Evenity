# ADR-007 · Timezone and start-time eligibility

**Status** Event discovery and timestamp validation implemented in Phase 3 and booking eligibility implemented in Phase 4.

Require seconds, an explicit timezone offset and at most three fractional digits on input. Store UTC instants with millisecond precision and return UTC ISO 8601 values. The resulting UTC year must be 0001–9999. Administrators can create or reschedule historical events. Discovery compares against a single clock sample and requires a strictly later start. Clients will label the display timezone.

The PDF prohibits booking events that have passed and says the frontend disables booking once an event starts. The booking transaction samples an injectable clock after obtaining the event row lock and requires a start strictly later than that sample. The same sample becomes `booked_at`. An integration test advances time while PostgreSQL reports the request waiting on the lock. Seat replenishment accepts any active event because the assessment places the time limit on booking and cancellation. Future cancellation will sample the clock after acquiring its locks. [Booking integration tests](../../apps/api/tests/bookings.db.test.ts)
