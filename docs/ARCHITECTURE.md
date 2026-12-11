# Architecture

Evenity uses a modular Express API, PostgreSQL and a separately built React SPA in one npm workspace. Phase 5 completes the backend with personal booking history and transactional cancellation alongside authentication, event management, discovery, booking and seat replenishment.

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

| Planned web route     | Access and purpose                                       |
| --------------------- | -------------------------------------------------------- |
| `/`                   | Public landing and sign-in links                         |
| `/register`, `/login` | Public account forms                                     |
| `/events`             | Authenticated event dashboard, search and booking form   |
| `/bookings`           | Authenticated history, tickets and eligible cancellation |
| `/admin/events`       | Admin event CRUD and inventory forms                     |

React Router will guard navigation. TanStack Query will fetch events and bookings and refresh affected data after writes. Use a same-origin API through the Vite proxy in development and the hosting configuration in production. Keep access tokens in memory for the initial flow. Configure TLS and inject production secrets on the server. The API supports one configured browser origin for separate hosting. JSON bodies have an 8 KiB cap on authentication and event and booking mutations that parse JSON. Authentication operations are rate-limited by socket address.

HTML controls own focus, navigation and user input. Optional video and Three.js layers consume React presentation data with static, reduced-motion and no-WebGL fallbacks. [3D design](3D-DESIGN.md)
