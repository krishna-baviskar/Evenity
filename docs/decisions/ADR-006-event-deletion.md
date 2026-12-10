# ADR-006 · Event deletion and booking history

**Status** Accepted for the design.

The PDF requires event deletion and booking history without prescribing their interaction. Use a deletion timestamp and keep the event record, event code and booking references. Exclude deleted events from discovery and new bookings. Reject updates and seat additions on deleted events.

Existing owners can read their bookings and cancel before the event’s stored start time. Cancellation restores seats on the retained record. Deletion and booking take the same event lock so their ordering determines whether a new booking can proceed.
