# ADR-007 · Timezone and start-time eligibility

**Status** Accepted for the design.

Require an explicit timezone offset on input and store UTC instants with millisecond precision. Return UTC ISO 8601 values and label the display timezone. Treat the current scheduled instant as the eligibility boundary.

The PDF prohibits booking events that have passed and says the frontend disables booking once an event starts. Evenity uses a strict before-start condition for discovery, booking and cancellation. Sample an injectable clock after acquiring the transaction locks required for the check. Test before, at and after the boundary.
