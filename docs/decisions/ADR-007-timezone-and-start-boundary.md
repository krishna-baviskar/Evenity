# ADR-007 · Timezone and start-time eligibility

**Status** Event discovery and timestamp validation implemented in Phase 3. Booking rules are planned.

Require seconds, an explicit timezone offset and at most three fractional digits on input. Store UTC instants with millisecond precision and return UTC ISO 8601 values. The resulting UTC year must be 0001–9999. Administrators can create or reschedule historical events. Discovery compares against a single clock sample and requires a strictly later start. Clients will label the display timezone.

The PDF prohibits booking events that have passed and says the frontend disables booking once an event starts. The later booking and cancellation transactions will sample an injectable clock after taking the locks needed for eligibility and require the check to occur strictly before the stored start. Test before, at and after the boundary.
