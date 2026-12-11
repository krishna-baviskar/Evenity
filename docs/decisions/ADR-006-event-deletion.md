# ADR-006 · Event deletion and booking history

**Status** Logical deletion implemented in Phase 3 and confirmed booking protection implemented in Phase 4.

The PDF requires event deletion and booking history and leaves their interaction open. Deletion acquires the active event lock and returns `409 EVENT_HAS_ACTIVE_BOOKINGS` while it has confirmed bookings. An eligible deletion sets a timestamp and returns `204`, retaining the event row and its current unique code. Further deletion and update requests receive `404`. Listing and search exclude the row immediately.

Booking and seat replenishment require an active event and acquire the same lock as deletion. A booking committed first protects the event from deletion. A deletion committed first makes the event unavailable to the waiting buyer. Foreign keys preserve the historical relationship, and an event with only cancelled bookings remains eligible for logical deletion. Owner-scoped history and cancellation belong to Phase 5. [Transaction decision](ADR-004-transactional-booking.md)
