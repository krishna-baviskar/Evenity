# ADR-004 · Transactional booking and concurrency

**Status** Implemented for booking, replenishment and deletion in Phase 4.

Booking, replenishment and deletion use Prisma interactive transactions at `READ COMMITTED`. Each acquires the active event row first using parameterized `SELECT … FOR UPDATE`. The PostgreSQL adapter sets `search_path` to the configured schema for the lock query. Event updates acquire a conflicting row lock through their existing single write. Future cancellation will take the event lock first and the booking lock second.

After locking, booking samples the clock, checks availability, captures the event price and decrements availability. The confirmed booking is inserted in the same transaction. Replenishment checks the capacity ceiling and increases both counters together. Delete checks for confirmed bookings under the lock. At `READ COMMITTED`, a waiter sees the current committed row, including any updated price, schedule or inventory. If the event was deleted, the active predicate excludes it.

PostgreSQL lock acquisition has a five-second timeout per lock, and Prisma enforces a ten-second interactive transaction timeout. Unexpected database errors use the generic `500` envelope. The API attempts each request once. A lost response can leave the commit outcome uncertain to the caller. Each independently accepted request creates a booking, and request idempotency belongs to the later Booking Integrity Engine. The transaction does local database work and domain checks while holding the lock. [PostgreSQL contention and rollback evidence](../../reports/phase-4.md)
