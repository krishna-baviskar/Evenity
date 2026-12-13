# Checkout and sandbox payments

Checkout creates an order separate from its payment and booking. The sandbox authorization and verification paths check the payment and signature. Webhook processing records provider event IDs for duplicate detection. Capturing a payment after the hold expires triggers reconciliation or a sandbox refund if inventory cannot be fulfilled. Provider-style identifiers are not evidence of a live banking integration.

```mermaid
sequenceDiagram
  participant Client
  participant Checkout
  participant Sandbox
  Client->>Checkout: Create order
  Client->>Sandbox: Authorize payment
  Sandbox-->>Client: Verification details
  Client->>Checkout: Verify payment
  Checkout-->>Client: Order and fulfillment status
```

## Price snapshots and retries

The order summary separates ticket subtotal, add-on subtotal, convenience fee, discount and final total. Monetary totals backed by database big integers are serialized as decimal strings. Render the server’s final amount at confirmation. An order can require reconciliation even when the payment provider reports a capture: fulfillment still depends on inventory. The webhook event table and the client’s order idempotency key protect different retry boundaries.

## Implementation

- [checkout-payments.ts](../apps/api/src/commerce/checkout-payments.ts)
- [ticket-tokens.ts](../apps/api/src/commerce/ticket-tokens.ts)
- [CommercialCheckoutDialog.tsx](../apps/web/src/bookings/CommercialCheckoutDialog.tsx)

[Documentation index](README.md)
