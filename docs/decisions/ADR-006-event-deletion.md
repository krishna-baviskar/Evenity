# ADR-006 · Event deletion and booking history

**Status** Logical deletion implemented in Phase 3, confirmed booking protection in Phase 4, and history and cancellation integration in Phase 5.

The PDF requires event deletion and booking history and leaves their interaction open. Deletion acquires the active event lock and returns `409 EVENT_HAS_ACTIVE_BOOKINGS` while it has confirmed bookings. An eligible deletion sets a timestamp and returns `204`, retaining the event row and its current unique code. Further deletion and update requests receive `404`. Listing and search exclude the row immediately.

Booking and seat replenishment require an active event and acquire the same lock as deletion. A booking committed first protects the event from deletion. A deletion committed first makes the event unavailable to the waiting buyer. If cancellation removes the last confirmation first, a waiting deletion can proceed. A deletion evaluated first conflicts while that confirmation exists. Foreign keys retain the historical relationship, and a caller can read their cancelled booking and its associated event after logical deletion. [Transaction decision](ADR-004-transactional-booking.md) · [Deletion ordering evidence](../../reports/phase-5.md)
