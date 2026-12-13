# PostgreSQL design

Phase 2 authentication uses the `users` table and `user_role` enum from the initial Prisma migration. Phase 3 adds `events` and an active discovery index. Phase 4 adds `bookings` and the `booking_status` enum. Phase 5 uses the existing schema and migrations for history and cancellation. Phase 7 adds backward-compatible `booking_mode`, `venue_layout`, `event_seats` and `booking_seats` for persistent assigned-seat reservations. [Users migration](../apps/api/prisma/migrations/20261211000000_create_users/migration.sql) · [Events migration](../apps/api/prisma/migrations/20261211000100_create_events/migration.sql) · [Discovery index migration](../apps/api/prisma/migrations/20261211000200_index_upcoming_events/migration.sql) · [Booking migration](../apps/api/prisma/migrations/20261211000300_create_bookings/migration.sql) · [Assigned seating migration](../apps/api/prisma/migrations/20261211000400_add_assigned_seating/migration.sql)

## Core entities

| Table        | Field or group                                         | Type and constraints                                                                                                      |
| ------------ | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| Users        | `id`                                                   | UUID primary key                                                                                                          |
| Users        | `name`, `email`, `password_hash`                       | Required text. Store canonical email with a unique constraint. Store the Argon2id hash including its parameters.          |
| Users        | `role`                                                 | Required enum, `CUSTOMER` by default or `ADMIN` through operator provisioning                                             |
| Users        | `created_at`, `updated_at`                             | Required `timestamptz(3)`                                                                                                 |
| Events       | `id`, `code`                                           | UUID primary key and required unique code, trimmed and canonicalized to uppercase                                         |
| Events       | `name`, `venue`, `category`                            | Required text                                                                                                             |
| Events       | `starts_at`                                            | Required `timestamptz(3)`                                                                                                 |
| Events       | `ticket_price_minor`                                   | Non-negative integer in INR paise                                                                                         |
| Events       | `total_capacity`, `available_seats`                    | Integers with `0 <= available_seats <= total_capacity`                                                                    |
| Events       | `created_at`, `updated_at`, `deleted_at`               | `timestamptz(3)`. The deletion timestamp is nullable.                                                                     |
| Bookings     | `id`, `user_id`, `event_id`                            | UUID primary key and required foreign keys. Restrict parent deletion to preserve history.                                 |
| Bookings     | `ticket_quantity`, `unit_price_minor`                  | Positive integer quantity and non-negative integer price snapshot                                                         |
| Bookings     | `total_price_minor`                                    | Non-negative bigint equal to `unit_price_minor::bigint * ticket_quantity`                                                 |
| Bookings     | `currency`                                             | Required text constrained to `INR`                                                                                        |
| Bookings     | `status`, `booked_at`, `cancelled_at`                  | Required `CONFIRMED` or `CANCELLED` and booking timestamp. The cancellation timestamp is set only for cancelled bookings. |
| Events       | `booking_mode`, `venue_layout`                         | `GENERAL_ADMISSION` (default) or `ASSIGNED_SEATING`, plus optional JSONB procedural venue configuration                   |
| EventSeats   | `id`, `event_id`, `seat_id`, `active_booking_id`       | Unique `(event_id, seat_id)` seat inventory row; `active_booking_id` references `bookings(id)` while currently reserved   |
| BookingSeats | `booking_id`, `event_seat_id`, `seat_id`, `sort_order` | Historical record of assigned seats attached to a booking across confirmation and cancellation                            |

```mermaid
erDiagram
    USER ||--o{ BOOKING : places
    EVENT ||--o{ BOOKING : receives
    USER {
        uuid id PK
        text email UK
        enum role
    }
    EVENT {
        uuid id PK
        text code UK
        datetime starts_at
        datetime deleted_at
        int total_capacity
        int available_seats
    }
    BOOKING {
        uuid id PK
        uuid user_id FK
        uuid event_id FK
        int ticket_quantity
        int unit_price_minor
        bigint total_price_minor
        text currency
        datetime booked_at
        datetime cancelled_at
        enum status
    }
```

## Event persistence and discovery

The events migration uses PostgreSQL `NOT NULL` and named checks for canonical code format, nonblank descriptions, nonnegative prices and capacity, and available seats between zero and capacity. Event codes use one unique index across active and deleted rows. The API trims the submitted code, validates its 1–64 ASCII characters and uppercases it. The database format check enforces the same canonical form for direct writes.

The partial B-tree index `events_active_starts_at_id_idx` covers `(starts_at, id)` for rows with `deleted_at IS NULL`. It matches the common discovery predicate and order, and lets PostgreSQL skip deleted rows in the index. PostgreSQL chooses the plan based on table statistics. The index and database checks live in version-controlled SQL migrations. Substring filters run in PostgreSQL. Add specialized search indexes when query plans and workloads justify them.

Update targets the row by UUID and includes `deleted_at IS NULL` in the write predicate. PostgreSQL acquires a row lock and rechecks the predicate after a concurrent change. A write to an absent or deleted event changes zero rows. A code conflict aborts the full statement. Deletion acquires the same event lock through `SELECT … FOR UPDATE` before checking for confirmed bookings and setting the deletion timestamp. An eligible deletion preserves the event row and its code. [Phase 3 verification](../reports/phase-3.md) · [Deletion decision](decisions/ADR-006-event-deletion.md)

## Authentication persistence

Registration and provisioning normalize emails before inserting. PostgreSQL resolves concurrent inserts using `users_email_key`, and Prisma's typed constraint error identifies that index for response handling. The `user_role` enum limits persisted roles to `CUSTOMER` and `ADMIN`. Public queries select identity and profile fields separately from the login query that reads the hash.

Integration tests verify the loopback URL, database and role before applying committed migrations to a generated schema. The fixture passes that schema URL to application and operator processes and drops the generated schema it created. [Test fixture](../apps/api/tests/test-postgres.ts)

## Booking persistence

`bookings` has restrictive user and event foreign keys on delete and update. Index `(user_id, booked_at DESC, id)` supports owner lookup and stable history order. Index `(event_id, status)` supports deletion protection and the confirmed-ticket sum for cancellation. The status index supports queries across events. PostgreSQL enforces positive quantities, nonnegative amounts, matching price multiplication, INR and a cancellation timestamp exactly when status is `CANCELLED`.

History selects caller-scoped booking fields and their event metadata through the Prisma relation, with no per-booking lookups. The relation includes logically deleted events. The retained row supplies the current event code, name, venue, category and schedule. The API returns the full history in one response and memory and transfer costs grow with its size.

Unit prices and quantities fit PostgreSQL `INTEGER`. The largest possible product is `4611686014132420609` paise and fits PostgreSQL `BIGINT`. JavaScript multiplies `bigint` operands. The API serializes the total as decimal digits in a JSON string, including `"0"` for a free event. Queries preserve the stored snapshot if the event price changes. [Money decision](decisions/ADR-005-money.md)

Require seconds and an explicit ISO 8601 offset on time inputs. Store instants in `timestamptz(3)` and serialize UTC ISO 8601. Discovery compares against one clock sample. Booking samples the injected clock after acquiring the event row lock for the strict start rule and `booked_at`. Cancellation samples it after the event and booking locks for the same rule and `cancelled_at`. The browser will format times and label the timezone. [Start-time decision](decisions/ADR-007-timezone-and-start-boundary.md)

## Inventory consistency

An administrator can submit the venue configuration with event creation. For assigned seating, the API generates unique seat IDs and checks the submitted capacity before the database write. A single Prisma nested write stores the event, layout and seat rows. A rejected layout leaves the code available for a corrected publication. [Database regression](../apps/api/tests/events-create.db.test.ts)

Creation initializes capacity and availability to the same value. General event updates preserve both counters. Every event, including a logically deleted event, satisfies this invariant through the API.

```text
Total capacity = Available seats + Sum of confirmed ticket quantities
```

Booking, replenishment, deletion and cancellation use `READ COMMITTED` with a parameterized `SELECT … FOR UPDATE` on the event UUID. A connection uses the same schema for the lock query and Prisma reads and writes. A waiting operation sees the preceding committed price, schedule, deletion state and inventory. Booking decreases availability and inserts the confirmation together. Replenishment checks headroom before increasing both counters. Cancellation locks and rechecks the booking after the event, validates the confirmed-ticket sum, marks the row cancelled and increments availability by its original quantity. Mutations of distinct events can take their event locks independently. [Transaction decision](decisions/ADR-004-transactional-booking.md)

Row checks enforce the counter and amount bounds. The cross-table invariant relies on the API's transaction design. An invariant violation detected during cancellation aborts the transaction and returns a sanitized error. The booking and cancellation fault-injection tests verify rollback of the first write when the second fails. Direct maintenance writes must preserve the same invariant. [Phase 4 verification](../reports/phase-4.md) · [Phase 5 verification](../reports/phase-5.md)

## Read-only booking integrity audit

Run `npm run --silent bookings:audit` with `DATABASE_URL` pointing to a migrated database. The command uses the configured schema. Use a role with read access to `events`, `bookings` and `users` when available. It opens one PostgreSQL `REPEATABLE READ`, read-only transaction and scans the tables within a 60-second transaction timeout.

The auditor checks capacity bounds and reconciles availability plus confirmed ticket quantities against total capacity. For `ASSIGNED_SEATING` events, it additionally reconciles total `event_seats` rows against `total_capacity` (`ASSIGNED_SEAT_CAPACITY_MISMATCH`) and unreserved `event_seats` (`active_booking_id IS NULL`) against `available_seats` (`ASSIGNED_SEAT_AVAILABILITY_MISMATCH`). Cancelled quantities are excluded and logical deletions are included. It flags confirmed tickets on deleted events, incorrect price products or currency, inconsistent status and cancellation timestamps, and missing event or owner rows. Discrepancies identify the affected rows and reason codes. Subsequent commits can change the result of another audit. The snapshot captures committed records visible when its first query runs. [Auditor implementation](../apps/api/src/bookings/integrity-audit.ts) · [Integration tests](../apps/api/tests/booking-integrity.db.test.ts) · [Assigned seating tests](../apps/api/tests/assigned-seating.db.test.ts)

Standard output is a single JSON object. Counts and confirmed ticket totals use decimal strings. Exit `0` means the audit found no discrepancies, exit `1` means it found discrepancies, and exit `2` means it could not complete the audit and wrote a generic diagnostic to standard error.

```json
{
  "version": 1,
  "ok": true,
  "eventsChecked": "2",
  "bookingsChecked": "2",
  "eventDiscrepancies": [],
  "bookingDiscrepancies": []
}
```

## Future entities

- **Inventory movement** records the signed seat change, event, optional booking, actor and time in the inventory transaction.
- **Idempotency record** keys a request by caller and operation, with a request fingerprint and persisted result for safe retries.
- **Audit record** captures authorized admin and material booking changes with restricted access and retention.

See [database setup](../README.md#database-setup) for separate development and test instances.

## Programme discovery and favourites

The additive programme migration introduces optional city, language, genre, performer and synopsis columns. Older events keep null values until an administrator supplies details. The favourites migration adds one association per account and event, enforced by a composite primary key. Removing a favourite affects only the authenticated owner's association. The collection reads current event availability and filters out deleted and past performances.

## Commercial platform persistence

Migration [`20261212000300_commercial_platform`](../apps/api/prisma/migrations/20261212000300_commercial_platform/migration.sql) extends PostgreSQL without altering historical `events` or `bookings` check constraints:

- **`venues` and `venue_halls`**: Reusable physical venues and auditoriums (`UNIQUE (venue_id, name)`, positive capacity and bounded `turnaround_minutes`). `events` links optionally via `venue_id`, `hall_id`, `series_id`, `duration_minutes`, `publication_status` (defaulting to `PUBLISHED`) and `class_prices` JSONB.
- **`seat_holds` and `seat_hold_items`**: Server-clocked temporary holds (`ACTIVE`, `EXPIRED`, `RELEASED`, `CONSUMED`) indexed by `(event_id, status, expires_at)`. Stale holds transition to `EXPIRED` inside event-locked transactions before checking seat or aggregate availability.
- **`food_products`, `coupons` and `coupon_redemptions`**: Non-negative paise prices and stock counters, `PERCENTAGE` / `FIXED` discount rules (`expires_at > starts_at`), and unique `(order_id)` redemptions indexed by `(coupon_id, user_id)`.
- **`commercial_orders`, `commercial_order_addons`, `payments`, `payment_webhook_events` and `refunds`**: Enforces `UNIQUE (user_id, idempotency_key)` and `UNIQUE (booking_id)`. Confirmed orders create standard `bookings` rows satisfying `total_price_minor = unit_price_minor * ticket_quantity` (preserving `auditBookingIntegrity`), while `commercial_orders` snapshots per-seat class prices, food items, discounts and final payable totals. Duplicate webhook deliveries deduplicate on `provider_event_id`.
- **`issued_tickets`, `ticket_check_ins`, `reviews`, `notifications` and `audit_logs`**: Unique `ticket_code` and HMAC-signed `qr_token` per pass, row-locked check-in history, `UNIQUE (event_id, user_id)` 1–5 star verified reviews, deduplicated in-app notifications, and append-only administrative audit logs.
