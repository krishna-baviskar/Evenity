# ADR-005 · Monetary value representation

**Status** Event pricing implemented in Phase 3 and booking price snapshots implemented in Phase 4.

The PDF leaves currency and precision open. Evenity starts in INR, storing unit prices as integer paise and booking totals as bigint paise. Capture the unit price at booking and calculate the total with integer arithmetic. Serialize the bigint total as a decimal digit string and format it at the display boundary.

Expose event price as `ticketPriceMinor` and validate values from 0 to 2,147,483,647. Search bounds are inclusive and use the same unit and range. Booking reads the current price under the event row lock and stores `unitPriceMinor`, `totalPriceMinor` and `currency`. `BigInt(unitPriceMinor) * BigInt(tickets)` is exact for every supported request. The maximum product is `4611686014132420609`, below the PostgreSQL bigint limit. Free events produce `"0"`. Updating event pricing affects subsequent bookings and preserves prior snapshots. [Booking schema](../openapi.yaml)
