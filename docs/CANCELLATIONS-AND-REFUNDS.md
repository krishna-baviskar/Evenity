# Cancellations and refunds

The API locks the event then the owned booking. It rejects an already cancelled booking, a deleted event or a performance that has started. It checks the inventory invariant before replenishing capacity, releases assigned seats and updates associated commercial records in the transaction. A sandbox refund record describes a simulated financial outcome.

```mermaid
sequenceDiagram
  participant Customer
  participant API
  participant DB
  Customer->>API: Cancel owned booking
  API->>DB: Lock event and booking
  API->>DB: Release inventory and update commercial records
  DB-->>API: Commit
  API-->>Customer: Cancelled booking
```

## Implementation

- [cancel-booking.ts](../apps/api/src/bookings/cancel-booking.ts)
- [checkout-payments.ts](../apps/api/src/commerce/checkout-payments.ts)

[Documentation index](README.md)
