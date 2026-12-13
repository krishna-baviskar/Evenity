# Architecture

Evenity uses a modular Express API, PostgreSQL and a separately built React SPA in one npm workspace. The SPA integrates the eleven assessment operations for customer and administrator workflows.

```mermaid
flowchart LR
    Web["React SPA"] --> Client["API client and query hooks"]
    Scene["Optional cinematic presentation"] --> Web
    Client --> Router["Express routes"]
    Router --> Boundary["Authentication, authorization and validation"]
    Boundary --> Controller["Controllers"]
    Controller --> Services["Auth, Events, Bookings and Inventory services"]
    Services --> Rules["Domain rules and injectable clock"]
    Services --> Repository["Repositories and transaction boundary"]
    Repository --> DB[("PostgreSQL via Prisma")]
    Controller --> Errors["Structured error middleware"]
    Services -.-> Errors
```

## Cinema booking presentation

On the authenticated cinema route, `BookPage` owns the event query, seat-map query and booking state. Spatial booking reads the existing seat-map endpoint for both admission modes, including events whose list entry omits the default general-admission mode. The cinema derives geometry from persisted coordinates or lays out unpositioned blocks around aisles. The server map determines which assigned seats can be reserved. General-admission viewpoints are illustrative and checkout submits the quantity. [Booking route](../apps/web/src/bookings/BookPage.tsx)

The HTML overlays own interaction and focus, and the two Three.js cameras share the scene. Review snapshots the chosen identifiers and price estimate. The confirmation dialog reads the receipt from `useBookingWorkflow` after the Express write commits. [Cinema presentation](../apps/web/src/spatial/cinema/CinemaBooking.tsx) · [Booking workflow](../apps/web/src/bookings/useBookingWorkflow.ts)

## Backend boundaries

| Layer                     | Responsibility                                                                                                                                                     |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Routing                   | Register the [required API paths](REQUIREMENTS.md#required-api) and apply access rules. Match the static search route before a parameterized route could claim it. |
| Middleware and validation | Verify bearer tokens and load the principal. Enforce roles and validate request parameters, body and query with Zod.                                               |
| Controller                | Call a use case and map the result to an HTTP status and DTO.                                                                                                      |
| Application service       | Coordinate a use case, establish transactions and apply domain rules.                                                                                              |
| Domain                    | Define time eligibility, pricing and quantity rules independently of Express and Prisma.                                                                           |
| Repository                | Issue parameterized queries and map persistence records. When a use case supplies a transaction client, use that client for every participating read and write.    |
| Error middleware          | Map validation, domain, constraint and unexpected errors to a consistent response.                                                                                 |
| Contracts                 | Share API DTO types. Introduce OpenAPI with the corresponding routes.                                                                                              |

## Authentication and authorization

The registration route validates a name, email and password using Zod. The registration service hashes the password with Argon2id before the Prisma repository inserts the normalized email and assigns `CUSTOMER`. The PostgreSQL unique index enforces email uniqueness across concurrent writes. The repository selects the four public response fields. [Registration contract](../README.md#customer-registration)

Login verifies the Argon2id hash and issues a short-lived HS256 access token. Unknown accounts use a dummy hash and return the same error as incorrect passwords. The bearer guard verifies the signature and claims, looks up the current identity by subject, and rejects deleted accounts and role mismatches. The separate role guard checks the verified identity against the route's allowed roles.

The operator command creates administrators through the same validation, hashing and repository boundaries. The event router authenticates every call and requires `ADMIN` for creation, update, deletion and seat replenishment. Both roles can book and retrieve their own records. The personal booking router authenticates every call. History filters on the verified identity, and cancellation applies the same ownership check to administrators and customers. Unknown or non-owned booking IDs receive the same `404 BOOKING_NOT_FOUND` envelope. [Authentication decision](decisions/ADR-003-authentication-and-roles.md)

## Event management and discovery

The event router validates JSON, UUIDs and search parameters with Zod and calls the Prisma repository. The repository projects the public event fields and serializes times in UTC. Creation initializes available seats and total capacity to the same nonnegative count. Historical schedules are valid for administrators. PostgreSQL enforces canonical event codes with a unique index. Prisma `P2002` on that index maps to `409 EVENT_CODE_CONFLICT`.

Update accepts a nonempty subset of the editable fields. A single PostgreSQL write checks that the event is active, acquires its row lock and returns the stored result. Inventory fields, the UUID and creation timestamp stay fixed. Price changes affect future sales and preserve booking-time price snapshots. Rescheduling changes the start used by discovery and subsequent booking eligibility checks. [Money decision](decisions/ADR-005-money.md) · [Start-time decision](decisions/ADR-007-timezone-and-start-boundary.md)

Authenticated discovery samples the injected clock once and queries active rows with a start strictly after that instant. Search combines all supplied filters with AND. PostgreSQL applies case-insensitive substring matching for name and venue, with wildcard characters escaped as literals. Category matches its trimmed lowercase value exactly. Date ranges use an inclusive lower bound and exclusive upper bound. Price bounds are inclusive in paise. Listing and search both sort by start and UUID. [OpenAPI contract](openapi.yaml)

Delete locks the active row and checks for confirmed bookings within the same transaction. Confirmed bookings yield `409 EVENT_HAS_ACTIVE_BOOKINGS`. Otherwise deletion sets a timestamp and returns `204`, retaining the row, code and cancelled history. Unknown or already deleted events return `404`. [Deletion decision](decisions/ADR-006-event-deletion.md)

## Booking and inventory

```mermaid
sequenceDiagram
    participant Client as Authenticated client
    participant HTTP as Express controller
    participant Service as Booking service
    participant DB as PostgreSQL
    Client->>HTTP: Book tickets
    HTTP->>Service: Validated input and principal
    Service->>DB: Begin READ COMMITTED transaction and lock active event row
    DB-->>Service: Current event after acquiring the lock
    Service->>Service: Sample clock and check start and availability
    alt Eligible and every write succeeds
        Service->>DB: Decrease seats and insert booking with exact price snapshot
        Service->>DB: Commit
        Service-->>HTTP: Committed booking and event metadata
    else Rule or persistence error
        Service->>DB: End transaction with rollback
        Service-->>HTTP: Mapped error
    end
    HTTP-->>Client: JSON response
```

Booking, seat additions and deletion start by locking the active event with a parameterized `SELECT … FOR UPDATE`. The event update statement acquires a conflicting row lock, so repricing and rescheduling serialize with booking. Booking records the sampled instant and event price, then decrements availability and inserts the confirmation in the same transaction. Seat replenishment increments the two counters together, checks capacity headroom under the lock and permits historical active events. Failed booking persistence rolls back the inventory change. The HTTP response is sent after commit. [Database design](DATABASE.md) · [Transaction decision](decisions/ADR-004-transactional-booking.md)

Each accepted submission uses the inventory available at its transaction's turn. Submitting twice can produce two bookings. Cancellation begins with an ownership-scoped lookup inside its transaction to find the event. It locks the event first, then locks and reads the matching booking by ID, event and owner. The service checks status, active event, current start time and the confirmed-ticket total. It conditionally sets `CANCELLED` and `cancelledAt`, restores the persisted quantity in the same transaction and responds after commit. A retry by the owner receives `409 BOOKING_ALREADY_CANCELLED`. Unexpected transaction failures return a sanitized `500`, and clients can read history if the result of a request is uncertain. [Transaction decision](decisions/ADR-004-transactional-booking.md)

History uses a projected relation query ordered by booking time descending and UUID ascending. It includes past and logically deleted events and both booking statuses. The records carry persisted quantity, UTC booking and cancellation times, and exact INR paise prices. The associated event metadata reflects the current row. Both booking endpoints omit account fields. The unpaginated history response grows with the caller's number of bookings. [OpenAPI contract](openapi.yaml)

## HTTP and frontend integration

Use `201` for registration, event creation and booking, `200` for reads, login, updates, seat additions and cancellations, and `204` for eligible deletion. Return `400` for invalid data, `401` for invalid or missing credentials, `403` for insufficient role, `404` for an unavailable event or unavailable booking reference, and `409` for domain conflicts. The `error` object contains a stable code and safe message. Unexpected failures use a generic `500` with a request identifier linked to a sanitized log. [OpenAPI contract](openapi.yaml)

| Web route                                     | Access and purpose                                                     |
| --------------------------------------------- | ---------------------------------------------------------------------- |
| `/`                                           | Public landing and category links                                      |
| `/register`, `/login`                         | Public account forms and sign-in recovery                              |
| `/events`                                     | Authenticated upcoming event discovery and combined search             |
| `/book`                                       | Authenticated event selection before opening checkout                  |
| `/events/:eventId`, `/book/:eventId`          | Authenticated event details, quantity review and committed ticket      |
| `/bookings`                                   | Authenticated booking wallet and eligible cancellation                 |
| `/bookings/:bookingId/experience`             | Customer auditorium for an upcoming confirmed booking                  |
| `/admin`, `/admin/events`                     | Command Centre, upcoming and historical events, inventory and deletion |
| `/admin/events/new`, `/admin/events/:id/edit` | Administrator publication and partial update forms                     |

React Router guards navigation using the role returned by the login API. Protected requests are authorized independently by Express. The React provider keeps the access token and identity in memory. A full reload or new tab starts signed out. Logout and protected `401` responses clear the query cache. A late response from a previous session cannot expire the current session or populate its cache. Sign-in return destinations are checked against same-origin application routes and role requirements. Executing script in an open tab still has the privileges of that page and session. [Authentication decision](decisions/ADR-003-authentication-and-roles.md)

The HTTP client serializes bodies, validates status and Zod response schemas, and forwards bearer credentials only on protected operations. Interface copy uses known machine-readable errors and generic fallback text. The default `/api` base uses the Vite development proxy. `VITE_API_BASE_URL` can select a separate backend with the existing exact CORS origin. Same-origin requests can surface sanitized request IDs and retry intervals when the API sends them. [HTTP client](../apps/web/src/lib/http.ts) · [OpenAPI contract](openapi.yaml)

TanStack Query keeps upcoming events, search results, managed events, seat maps and personal bookings under private account keys. Customer event details select the event by UUID from the upcoming collection. The administrator reads `GET /api/events/managed` for upcoming and historical events and selects the published UUID when returning from the editor. Each account can refresh its own list. Search stores filters in the URL and cancels obsolete reads. Booking and cancellation invalidate the account’s inventory and history. The ticket’s seat view reads the same saved layout and availability as checkout. Safe transient reads retry once. [Event queries](../apps/web/src/events/queries.ts) · [Query keys and refresh](../apps/web/src/lib/server-state.ts)

Booking preview uses integer paise and BigInt multiplication. Confirmation uses the committed response and history uses the persisted decimal string. An interrupted booking response can leave a committed reservation. The checkout keeps that intent locked, refreshes the personal wallet and asks the customer to check recent tickets. Wallet contents can confirm a known ticket status after cancellation. They cannot attribute indistinguishable bookings to individual requests. [Transaction decision](decisions/ADR-004-transactional-booking.md)

Protected page modules load by route, and Three.js WebGL canvases (`VenueWebglCanvas`, `AuthPortalWebglCanvas`, `TicketRevealWebglCanvas`) lazy-load only when WebGL is available and `Cinematic` or `Performance` mode is active. A route error boundary preserves the app shell and offers reload. HTML controls own focus, navigation and user input. `useBookingWorkflow` exposes typed receipt and conflict states across both `GENERAL_ADMISSION` (`{ tickets }`) and `ASSIGNED_SEATING` (`{ tickets, seatIds }`, backed by `GET /api/events/:id/seats` and `PUT /api/events/:id/venue` under the same `SELECT … FOR UPDATE` event lock). [Booking workflow](../apps/web/src/bookings/useBookingWorkflow.ts) · [3D design](3D-DESIGN.md)

## Discovery and venue inspection

The Events workspace queries PostgreSQL through the authenticated events API. Code, city, genre, language, performer, schedule and price filters combine on the server. Search can order by scheduled start, creation time or price. The selected city is stored locally under the account identifier. Favourites use a database association and account-scoped query keys.

Opening an event's venue preview loads its saved seat map on demand. The admin editor, discovery dialog and ticket experience share the auditorium renderer. Customers can inspect a published plan before choosing tickets. The preview uses the Classic plan when WebGL is unavailable and reports missing layouts explicitly.

## Commercial entertainment platform modules

- **Reusable venues, halls and showtimes**: Administrators create reusable `venues` and `venue_halls` (`POST /api/venues`) and schedule multi-occurrence performances (`POST /api/events/:id/showtimes`) grouped by `series_id`. Each occurrence is an independent `events` row with its own capacity, `event_seats` inventory and immutable layout snapshot. Row-locked hall scheduling rejects overlapping windows (`duration_minutes + turnaround_minutes`).
- **Configurable seat-class pricing and temporary holds**: Administrators set authoritative minor-unit class prices (`PUT /api/events/:id/pricing`). Proceeding into commercial checkout creates a server-clocked 5-minute `seat_holds` record (`POST /api/events/:id/holds`, `DELETE /api/holds/:id`) under the event and seat locks. Held seats are hidden from other buyers in `GET /api/events/:id/seats` and protected against direct `POST /api/events/:id/book` until released, consumed or expired.
- **Food add-ons, coupons, checkout and sandbox payments**: `POST /api/checkout/orders` keys orders by `(user_id, idempotency_key)`, row-locks `food_products` stock and `coupons` usage limits, and calculates authoritative ticket, add-on, discount and payable paise totals on the server. The Razorpay-compatible sandbox payment adapter (`POST /api/payments/:id/sandbox-authorize`, `POST /api/payments/verify`, `POST /api/payments/webhooks/sandbox`) verifies HMAC-SHA256 signatures with `timingSafeEqual`, deduplicates `payment_webhook_events`, and reconciles late captures after hold expiry into automatic sandbox refunds (`RECONCILIATION_REQUIRED` / `REFUNDED`) rather than overselling. Live payment collection remains disabled.
- **Digital passes, atomic QR check-in, reviews, notifications and analytics**: Confirmed bookings issue PII-free HMAC-signed `issued_tickets` (`GET /api/tickets/me`). `POST /api/admin/check-in/scan` locks the ticket row `FOR UPDATE` so concurrent scans accept at most one admission (`409 TICKET_ALREADY_CHECKED_IN`) and writes an `audit_logs` record. Verified event reviews (`POST /api/events/:id/reviews`), persistent account notifications (`GET /api/notifications`), financial vs. reservation analytics (`GET /api/admin/analytics`), and formula-sanitized CSV exports (`GET /api/admin/analytics/export.csv`) operate within the same modular monolith.
