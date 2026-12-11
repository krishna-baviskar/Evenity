# ADR-006 · Event deletion and booking history

**Status** Logical deletion implemented in Phase 3. Booking behavior is planned.

The PDF requires event deletion and booking history without prescribing their interaction. Deletion sets a timestamp and keeps the event row and its current unique code. The first deletion returns `204`. Further deletion or update requests receive `404`. Listing and search exclude the row immediately.

The booking phase will retain foreign keys to the event. New bookings and seat additions will require an active event. Existing owners will be able to read their bookings and cancel before the stored start time, restoring seats on the retained row. PostgreSQL obtains a row lock during deletion. Booking will lock the same row before reading eligibility.
