# PostgreSQL design

Phase 2 authentication uses the `users` table and `user_role` enum from the initial Prisma migration. Phase 3 adds `events` and an active discovery index. The booking rows below describe the planned logical schema. [Users migration](../apps/api/prisma/migrations/20261211000000_create_users/migration.sql) · [Events migration](../apps/api/prisma/migrations/20261211000100_create_events/migration.sql) · [Discovery index migration](../apps/api/prisma/migrations/20261211000200_index_upcoming_events/migration.sql)

## Core entities

| Table    | Field or group                           | Type and constraints                                                                                                      |
| -------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Users    | `id`                                     | UUID primary key                                                                                                          |
| Users    | `name`, `email`, `password_hash`         | Required text. Store canonical email with a unique constraint. Store the Argon2id hash including its parameters.          |
| Users    | `role`                                   | Required enum, `CUSTOMER` by default or `ADMIN` through operator provisioning                                             |
| Users    | `created_at`, `updated_at`               | Required `timestamptz(3)`                                                                                                 |
| Events   | `id`, `code`                             | UUID primary key and required unique code, trimmed and canonicalized to uppercase                                         |
| Events   | `name`, `venue`, `category`              | Required text                                                                                                             |
| Events   | `starts_at`                              | Required `timestamptz(3)`                                                                                                 |
| Events   | `ticket_price_minor`                     | Non-negative integer in INR paise                                                                                         |
| Events   | `total_capacity`, `available_seats`      | Integers with `0 <= available_seats <= total_capacity`                                                                    |
| Events   | `created_at`, `updated_at`, `deleted_at` | `timestamptz(3)`. The deletion timestamp is nullable.                                                                     |
| Bookings | `id`, `user_id`, `event_id`              | UUID primary key and required foreign keys. Restrict parent deletion to preserve history.                                 |
| Bookings | `ticket_quantity`, `unit_price_minor`    | Positive integer quantity and non-negative integer price snapshot                                                         |
| Bookings | `total_price_minor`                      | Non-negative bigint equal to `unit_price_minor::bigint * ticket_quantity`                                                 |
| Bookings | `status`, `booked_at`, `cancelled_at`    | Required `CONFIRMED` or `CANCELLED` and booking timestamp. The cancellation timestamp is set only for cancelled bookings. |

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
        enum status
    }
```

## Event persistence and discovery

The events migration uses PostgreSQL `NOT NULL` and named checks for canonical code format, nonblank descriptions, nonnegative prices and capacity, and available seats between zero and capacity. Event codes use one unique index across active and deleted rows. The API trims the submitted code, validates its 1–64 ASCII characters and uppercases it. The database format check enforces the same canonical form for direct writes.

The partial B-tree index `events_active_starts_at_id_idx` covers `(starts_at, id)` for rows with `deleted_at IS NULL`. It matches the common discovery predicate and order, and lets PostgreSQL skip deleted rows in the index. PostgreSQL chooses the plan based on table statistics. The index and database checks live in version-controlled SQL migrations. Substring filters run in PostgreSQL. Add specialized search indexes when query plans and workloads justify them.

Update and logical deletion target the row by UUID and include `deleted_at IS NULL` in the write predicate. PostgreSQL acquires the row lock and rechecks the predicate after a concurrent change. A write to an absent or deleted event changes zero rows. A code conflict aborts the full statement. [Phase 3 verification](../reports/phase-3.md)

## Authentication persistence

Registration and provisioning normalize emails before inserting. PostgreSQL resolves concurrent inserts using `users_email_key`, and Prisma's typed constraint error identifies that index for response handling. The `user_role` enum limits persisted roles to `CUSTOMER` and `ADMIN`. Public queries select identity and profile fields separately from the login query that reads the hash.

Integration tests verify the loopback URL, database and role before applying committed migrations to a generated schema. The fixture passes that schema URL to application and operator processes and drops the generated schema it created. [Test fixture](../apps/api/tests/test-postgres.ts)

## Money and time

INR and integer paise are Evenity choices. Validate prices as non-negative PostgreSQL integer values. Reject capacities or quantities outside the PostgreSQL integer range. Use integer arithmetic for totals and send bigint totals as strings of decimal digits in JSON. Preserve the snapshot and total when an event price changes.

Require seconds and an explicit ISO 8601 offset on time inputs. Store instants in `timestamptz(3)` and serialize UTC ISO 8601. Discovery compares against one clock sample and excludes events at the exact start. The browser will format times and label the timezone. The later booking and cancellation operations will sample the clock after acquiring the required locks and exclude events at the exact start.

## Inventory consistency

Creation initializes capacity and availability to the same value. General event updates preserve both counters. Once bookings exist, every event, including a logically deleted event, must satisfy this invariant.

```text
Total capacity = Available seats + Sum of confirmed ticket quantities
```

The booking phase will use `READ COMMITTED` with `SELECT … FOR UPDATE` on the event. Booking will check inventory under the lock, decrease availability and insert a confirmed booking. Cancellation will take the event lock before the booking lock, check ownership, time and status, and update status and seats in one transaction. Seat addition will increase both counters under the same event lock. Failure rolls back every change. Operations against distinct event rows can proceed independently.

The invariant spans rows and relies on transaction discipline and integration tests. Database checks constrain individual amounts and statuses. Reserve event codes after logical deletion and keep existing bookings linked to their event.

## Future entities

- **Inventory movement** records the signed seat change, event, optional booking, actor and time in the inventory transaction.
- **Idempotency record** keys a request by caller and operation, with a request fingerprint and persisted result for safe retries.
- **Audit record** captures authorized admin and material booking changes with restricted access and retention.

See [database setup](../README.md#database-setup) for separate development and test instances.
