# HTTP API reference

Paths below include their mount prefix. Send JSON to JSON handlers and a bearer token to protected routes. Object ownership is checked separately from authentication. A sandbox webhook authenticates the raw body by signature. For assessment request and response examples see the [OpenAPI specification](openapi.yaml). Each handler link opens the parser, return payload and status handling for that operation.

- `GET /api/health` — public. [Health handler](../apps/api/src/app.ts)
- `GET /api/admin/analytics` — Administrator. [Handler](../apps/api/src/commerce/admin-operations.ts#L342)
- `GET /api/admin/analytics/export.csv` — Administrator. [Handler](../apps/api/src/commerce/admin-operations.ts#L445)
- `GET /api/admin/audit-logs` — Administrator. [Handler](../apps/api/src/commerce/admin-operations.ts#L541)
- `GET /api/admin/bookings` — Administrator. [Handler](../apps/api/src/commerce/admin-operations.ts#L253)
- `GET /api/admin/check-in/stats` — Administrator. [Handler](../apps/api/src/commerce/admin-operations.ts#L201)
- `POST /api/admin/check-in/scan` — Administrator. [Handler](../apps/api/src/commerce/admin-operations.ts#L53)
- `POST /api/admin/reviews/:id/moderate` — Administrator. [Handler](../apps/api/src/commerce/admin-operations.ts#L495)
- `POST /api/auth/google` — Public. [Handler](../apps/api/src/auth/router.ts#L117)
- `POST /api/auth/google/challenge` — Public. [Handler](../apps/api/src/auth/router.ts#L103)
- `POST /api/auth/google/link` — Signed in. [Handler](../apps/api/src/auth/router.ts#L143)
- `POST /api/auth/login` — Public. [Handler](../apps/api/src/auth/router.ts#L86)
- `POST /api/auth/register` — Public. [Handler](../apps/api/src/auth/router.ts#L70)
- `POST /api/events/:id/book` — Signed in. [Handler](../apps/api/src/bookings/router.ts#L28)
- `GET /api/checkout/orders/:id` — Signed in. [Handler](../apps/api/src/commerce/checkout-payments.ts#L588)
- `POST /api/checkout/orders` — Signed in. [Handler](../apps/api/src/commerce/checkout-payments.ts#L602)
- `GET /api/coupons` — Signed in. [Handler](../apps/api/src/commerce/food-coupons.ts#L294)
- `POST /api/coupons` — Administrator. [Handler](../apps/api/src/commerce/food-coupons.ts#L311)
- `POST /api/coupons/preview` — Signed in. [Handler](../apps/api/src/commerce/food-coupons.ts#L352)
- `DELETE /api/events/:id` — Administrator. [Handler](../apps/api/src/events/router.ts#L284)
- `DELETE /api/events/:id/favourite` — Signed in. [Handler](../apps/api/src/events/router.ts#L219)
- `GET /api/events` — Signed in. [Handler](../apps/api/src/events/router.ts#L226)
- `GET /api/events/:id/seats` — Signed in. [Handler](../apps/api/src/events/router.ts#L93)
- `GET /api/events/:id/showtimes` — Signed in. [Handler](../apps/api/src/events/router.ts#L99)
- `GET /api/events/favourites` — Signed in. [Handler](../apps/api/src/events/router.ts#L197)
- `GET /api/events/managed` — Administrator. [Handler](../apps/api/src/events/router.ts#L237)
- `GET /api/events/search` — Signed in. [Handler](../apps/api/src/events/router.ts#L243)
- `POST /api/events` — Administrator. [Handler](../apps/api/src/events/router.ts#L180)
- `POST /api/events/:id/add-seats` — Administrator. [Handler](../apps/api/src/events/router.ts#L164)
- `POST /api/events/:id/showtimes` — Administrator. [Handler](../apps/api/src/events/router.ts#L103)
- `PUT /api/events/:id` — Administrator. [Handler](../apps/api/src/events/router.ts#L265)
- `PUT /api/events/:id/favourite` — Signed in. [Handler](../apps/api/src/events/router.ts#L208)
- `PUT /api/events/:id/pricing` — Administrator. [Handler](../apps/api/src/events/router.ts#L117)
- `PUT /api/events/:id/publication` — Administrator. [Handler](../apps/api/src/events/router.ts#L132)
- `PUT /api/events/:id/venue` — Administrator. [Handler](../apps/api/src/events/router.ts#L151)
- `POST /api/events/:id/holds` — Signed in. [Handler](../apps/api/src/bookings/holds.ts#L293)
- `GET /api/events/:id/reviews` — Signed in. [Handler](../apps/api/src/commerce/tickets-engagement.ts#L206)
- `POST /api/events/:id/reviews` — Signed in. [Handler](../apps/api/src/commerce/tickets-engagement.ts#L211)
- `POST /api/events/:id/reviews/:reviewId/report` — Signed in. [Handler](../apps/api/src/commerce/tickets-engagement.ts#L271)
- `GET /api/food-products` — Signed in. [Handler](../apps/api/src/commerce/food-coupons.ts#L75)
- `POST /api/food-products` — Administrator. [Handler](../apps/api/src/commerce/food-coupons.ts#L120)
- `PUT /api/food-products/:id` — Administrator. [Handler](../apps/api/src/commerce/food-coupons.ts#L142)
- `DELETE /api/holds/:id` — Signed in. [Handler](../apps/api/src/bookings/holds.ts#L277)
- `GET /api/notifications` — Signed in. [Handler](../apps/api/src/commerce/tickets-engagement.ts#L81)
- `POST /api/notifications/:id/read` — Signed in. [Handler](../apps/api/src/commerce/tickets-engagement.ts#L121)
- `POST /api/notifications/read-all` — Signed in. [Handler](../apps/api/src/commerce/tickets-engagement.ts#L107)
- `POST /api/payments/:id/sandbox-authorize` — Signed in. [Handler](../apps/api/src/commerce/checkout-payments.ts#L1008)
- `POST /api/payments/verify` — Signed in. [Handler](../apps/api/src/commerce/checkout-payments.ts#L1065)
- `POST /api/payments/webhooks/sandbox` — Signed webhook. [Handler](../apps/api/src/commerce/checkout-payments.ts#L908)
- `GET /api/bookings/me` — Signed in. [Handler](../apps/api/src/bookings/router.ts#L58)
- `POST /api/bookings/:id/cancel` — Signed in. [Handler](../apps/api/src/bookings/router.ts#L72)
- `GET /api/public/events` — Public. [Handler](../apps/api/src/events/public-router.ts#L19)
- `GET /api/public/events/:id/reviews` — Public. [Handler](../apps/api/src/events/public-router.ts#L61)
- `GET /api/public/events/:id/seats` — Public. [Handler](../apps/api/src/events/public-router.ts#L44)
- `GET /api/public/events/search` — Public. [Handler](../apps/api/src/events/public-router.ts#L26)
- `GET /api/tickets/me` — Signed in. [Handler](../apps/api/src/commerce/tickets-engagement.ts#L50)
- `GET /api/venues` — Signed in. [Handler](../apps/api/src/venues/router.ts#L90)
- `POST /api/venues` — Administrator. [Handler](../apps/api/src/venues/router.ts#L98)
- `PUT /api/venues/:id` — Administrator. [Handler](../apps/api/src/venues/router.ts#L126)

## Calling the API

- **Health.** A successful GET returns a JSON object with a status of ok. Health only checks that the HTTP application can respond.
- **General admission.** POST to the event booking path with a valid bearer token and a JSON body such as `{"tickets":2}`. A successful creation returns HTTP 201. For assigned seating, supply a `seatIds` array matching the requested quantity.
- **Holds.** The event hold endpoint accepts the booking selection and optional `holdDurationSeconds` from 30 to 900. A successful creation returns HTTP 201 with the hold. DELETE the owned hold to release it.
- **Checkout.** An order requires `eventId`, `holdId`, `idempotencyKey` and `paymentMode`. The two modes are `SANDBOX_PAYMENT` and `RESERVATION_ONLY`. Optional add-ons specify product ID and quantity; a coupon code is optional. Reuse the same idempotency key when retrying the same checkout.
- **Cancellation.** POST to the owned booking’s cancel path with no body or an empty JSON object. The response includes the booking and event. A second cancellation is rejected.
- **Errors.** A malformed booking request can return HTTP 400 with `{"error":{"code":"INVALID_INPUT","message":"Provide a valid ticket count."}}`. Treat the code and status as machine-readable. Refresh inventory after a conflict and request a fresh session when authentication expires.

## Implementation

- [app.ts](../apps/api/src/app.ts)
- [errors.ts](../apps/api/src/http/errors.ts)
- [index.d.ts](../packages/contracts/src/index.d.ts)

[Documentation index](README.md)
