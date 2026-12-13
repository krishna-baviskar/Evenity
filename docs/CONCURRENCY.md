# Concurrent reservations

The shared event transaction runs at Read Committed, sets a five-second local lock timeout and has a ten-second transaction timeout. A competing reservation for the same event waits on its row. After the first commit, the second request checks the updated inventory. The event-level lock simplifies cross-seat invariants at the cost of contention between unrelated seats at a busy performance.

```mermaid
sequenceDiagram
  participant A as Customer A
  participant DB as Event transaction
  participant B as Customer B
  A->>DB: Lock event and check seat
  B->>DB: Request same event lock
  A->>DB: Claim last seat and commit
  DB-->>B: Lock granted with updated inventory
  DB-->>B: Seat unavailable
```

## Implementation

- [event-lock.ts](../apps/api/src/events/event-lock.ts)
- [book-event.ts](../apps/api/src/bookings/book-event.ts)
- [cancel-booking.ts](../apps/api/src/bookings/cancel-booking.ts)

[Documentation index](README.md)
