# Booking lifecycle

The event lock serializes inventory updates. For general admission, the transaction checks requested quantity and snapshots unit and total price. For assigned seating it checks the submitted seat IDs and claim count. Successful reservations issue ticket records. The wallet reads bookings owned by the authenticated customer.

```mermaid
stateDiagram-v2
  [*] --> CONFIRMED
  CONFIRMED --> CANCELLED: Eligible owner cancellation
```

## Implementation

- [book-event.ts](../apps/api/src/bookings/book-event.ts)
- [booking-repository.ts](../apps/api/src/bookings/booking-repository.ts)
- [WalletPage.tsx](../apps/web/src/bookings/WalletPage.tsx)

[Documentation index](README.md)
