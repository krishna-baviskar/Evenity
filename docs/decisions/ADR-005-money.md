# ADR-005 · Monetary value representation

**Status** Event pricing implemented in Phase 3 and booking price snapshots implemented in Phase 4.

The PDF leaves currency and precision open. Evenity starts in INR, storing unit prices as integer paise and booking totals as bigint paise. Capture the unit price at booking and calculate the total with integer arithmetic. Serialize the bigint total as a decimal digit string and format it at the display boundary.

Expose event price as `ticketPriceMinor` and validate values from 0 to 2,147,483,647. Search bounds are inclusive and use the same unit and range. Booking reads the current price under the event row lock and stores `unitPriceMinor`, `totalPriceMinor` and `currency`. `BigInt(unitPriceMinor) * BigInt(tickets)` is exact for every supported request. The maximum product is `4611686014132420609`, below the PostgreSQL bigint limit. Free events produce `"0"`. Updating event pricing affects subsequent bookings and preserves prior snapshots. [Booking schema](../openapi.yaml)

History and cancellation serialize the stored amount through the same booking projection as confirmation. The price snapshot persists through cancellation and logical event deletion. Cancellation changes booking status and availability. Phase 6 formats the decimal paise string with BigInt and Indian digit grouping. Booking reviews use an estimate and confirmations show the committed amount if the price changed. Payment collection remains outside the assessment contract. [Booking lifecycle verification](../../reports/phase-5.md) · [Exact formatting test](../../apps/web/tests/money.test.ts)
