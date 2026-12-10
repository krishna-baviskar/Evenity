# Architecture

Evenity uses a modular Express API, PostgreSQL and a separately built React SPA in one npm workspace. Phase 2 implements authentication and authorization. The architecture diagrams also show the planned event and booking modules.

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

The operator command creates administrators through the same validation, hashing and repository boundaries. The event module will attach authentication and role middleware to the required routes. Booking cancellation will also require ownership, including for administrators. [Authentication decision](decisions/ADR-003-authentication-and-roles.md)

## Event management and discovery

Event creation persists the event and initializes available seats and total capacity to the same count. An admin updates descriptive fields, price or scheduled time with the row locked. Capacity changes use the add-seats route, which increases both counters by the same validated positive integer. A duplicate event code maps to a conflict on create and update.

Authenticated discovery lists active events with a start time strictly after the current time. Search combines supplied filters. Name and venue use case-insensitive substring matching with literal wildcard characters. Category uses a normalized exact match. Date ranges use an inclusive lower bound and exclusive upper bound. Price bounds are inclusive in minor units. Sort by start time and stable ID. Evenity chooses the combination, normalization and boundary semantics.

Delete marks an event as deleted. Discovery and new bookings exclude it, and booking history can still resolve its event. Owners may cancel bookings on deleted events before the stored start time. [Deletion decision](decisions/ADR-006-event-deletion.md)

## Booking and cancellation

```mermaid
sequenceDiagram
    participant Client as Authenticated client
    participant HTTP as Express controller
    participant Service as Booking service
    participant DB as PostgreSQL
    Client->>HTTP: Book tickets or cancel own booking
    HTTP->>Service: Validated input and principal
    Service->>DB: Begin transaction and lock event row
    alt Book
        Service->>Service: Check time, deletion state and availability
        Service->>DB: Decrease seats and insert booking with price snapshot
    else Cancel
        Service->>DB: Lock booking row and check owner and status
        Service->>Service: Check cancellation eligibility
        Service->>DB: Mark cancelled and restore seats
    end
    alt Eligible and every write succeeds
        Service->>DB: Commit
        Service-->>HTTP: Persisted result
    else Rule or persistence error
        Service->>DB: End transaction with rollback
        Service-->>HTTP: Mapped error
    end
    HTTP-->>Client: JSON response
```

Cancellation looks up the immutable event reference first and checks the booking again after locking the event. Booking, cancellation, seat additions, event updates and deletion serialize on the event row. Sample the injectable clock after taking the locks needed for the eligibility check. The booking records the sampled instant and event price. Inventory and booking changes roll back together. [Database design](DATABASE.md)

## HTTP and frontend integration

Use `201` for registration, event creation and booking. Use `200` for successful reads, login, updates, seat additions and cancellation, and `204` for deletion. Return `400` for invalid data, `401` for invalid or missing credentials, `403` for insufficient role, `404` for a missing resource or a booking owned by another user, and `409` for a duplicate code, insufficient seats or ineligible booking state. Use stable codes in an `error` object with a safe `message` and optional field details. Map unexpected errors to a generic `500`. Log a request identifier and exclude credentials and personal request bodies from logs.

| Planned web route     | Access and purpose                                       |
| --------------------- | -------------------------------------------------------- |
| `/`                   | Public landing and sign-in links                         |
| `/register`, `/login` | Public account forms                                     |
| `/events`             | Authenticated event dashboard, search and booking form   |
| `/bookings`           | Authenticated history, tickets and eligible cancellation |
| `/admin/events`       | Admin event CRUD and inventory forms                     |

React Router will guard navigation. TanStack Query will fetch events and refresh affected data after writes. Use a same-origin API through the Vite proxy in development and the hosting configuration in production. Keep access tokens in memory for the initial flow. Configure TLS and inject production secrets on the server. The API supports one explicitly configured browser origin for separate hosting, caps auth JSON at 8 KiB, and rate-limits each auth operation by socket address.

HTML controls own focus, navigation and user input. Optional video and Three.js layers consume React presentation data with static, reduced-motion and no-WebGL fallbacks. [3D design](3D-DESIGN.md)
