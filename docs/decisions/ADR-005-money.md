# ADR-005 · Monetary value representation

**Status** Event pricing implemented in Phase 3. Booking price snapshots are planned.

The PDF leaves currency and precision open. Evenity starts in INR, storing unit prices as integer paise and booking totals as bigint paise. Capture the unit price at booking and calculate the total with integer arithmetic. Serialize the bigint total as a decimal digit string and format it at the display boundary.

Expose event price as `ticketPriceMinor` and validate values from 0 to 2,147,483,647. Search bounds are inclusive and use the same unit and valid range. Future bookings will capture the price and preserve the captured amount and total when an administrator changes event pricing.
