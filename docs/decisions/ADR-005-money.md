# ADR-005 · Monetary value representation

**Status** Accepted for the design.

The PDF leaves currency and precision open. Evenity starts in INR, storing unit prices as integer paise and booking totals as bigint paise. Capture the unit price at booking and calculate the total with integer arithmetic. Serialize the bigint total as a decimal digit string and format it at the display boundary.

Validate bounds against database types and preserve the captured price and total when an admin changes the event pricing.
