# ADR-004 · Transactional booking and concurrency

**Status** Accepted for the design.

Serialize inventory changes through a PostgreSQL row lock on the event. Take the event lock first for every mutation and a booking lock second for cancellation. Evaluate eligibility and availability after locking, then persist the inventory change and its booking change in the same transaction.

At `READ COMMITTED`, waiting contenders observe the committed inventory after taking the lock. An event with one remaining seat yields one success under concurrent valid requests. Verify the invariant and rollback using separate PostgreSQL connections. Keep local domain checks and database work inside the locked section.
