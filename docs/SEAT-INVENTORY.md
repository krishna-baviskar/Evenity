# Seat inventory and holds

General admission counts tickets against a performance. Assigned seating also tracks individual seats and active booking references. Holds temporarily reserve capacity for a user. Availability calculations account for other customers’ active holds. Booking consumes the applicable hold, and release or expiry makes capacity eligible again.

```mermaid
stateDiagram-v2
  [*] --> ACTIVE
  ACTIVE --> RELEASED
  ACTIVE --> EXPIRED
  ACTIVE --> CONSUMED
```

## Implementation

- [holds.ts](../apps/api/src/bookings/holds.ts)
- [book-event.ts](../apps/api/src/bookings/book-event.ts)
- [venue-seating.ts](../apps/api/src/events/venue-seating.ts)

[Documentation index](README.md)
