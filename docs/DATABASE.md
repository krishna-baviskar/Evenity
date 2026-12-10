# PostgreSQL design

Phase 2 authentication uses the `users` table and `user_role` enum from the initial Prisma migration. The event and booking tables below describe the planned logical schema. [Users migration](../apps/api/prisma/migrations/20261211000000_create_users/migration.sql)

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

Use SQL migration checks where the Prisma schema cannot express a constraint. Start with indexes on active events by start time, bookings by user and booking time, and bookings by event and status. Add search indexes based on verified query plans.

## Authentication persistence

Registration and provisioning normalize emails before inserting. PostgreSQL resolves concurrent inserts using `users_email_key`, and Prisma's typed constraint error identifies that index for response handling. The `user_role` enum limits persisted roles to `CUSTOMER` and `ADMIN`. Public queries select identity and profile fields separately from the login query that reads the hash.

Integration tests verify the loopback URL, database and role before applying the committed migration to a generated schema. The fixture passes that schema URL to application and operator processes and drops only the generated schema it created. [Test fixture](../apps/api/tests/test-postgres.ts)

## Money and time

INR and integer paise are Evenity choices. Validate prices as non-negative PostgreSQL integer values. Reject capacities or quantities outside the PostgreSQL integer range. Use integer arithmetic for totals and send bigint totals as strings of decimal digits in JSON. Preserve the snapshot and total when an event price changes.

Require an explicit ISO 8601 offset on time inputs. Store instants in `timestamptz(3)` and serialize UTC ISO 8601. The browser formats times and labels the timezone. Use a single instant sampled after locking for each time-sensitive mutation. Equal-to-start is ineligible for booking and cancellation.

## Inventory consistency

For every event, including a logically deleted event, enforce this invariant.

```text
Total capacity = Available seats + Sum of confirmed ticket quantities
```

Use `READ COMMITTED` with `SELECT … FOR UPDATE` on the event. Booking checks inventory under the lock, decreases availability and inserts a confirmed booking. Cancellation takes the event lock before the booking lock, checks ownership, time and status, and updates status and seats in one transaction. Seat addition increases both counters under the same event lock. Failure rolls back every change. Operations against distinct event rows can proceed independently.

The invariant spans rows and relies on transaction discipline and integration tests. Database checks constrain individual amounts and statuses. Reserve event codes after logical deletion and keep existing bookings linked to their event.

## Future entities

- **Inventory movement** records the signed seat change, event, optional booking, actor and time in the inventory transaction.
- **Idempotency record** keys a request by caller and operation, with a request fingerprint and persisted result for safe retries.
- **Audit record** captures authorized admin and material booking changes with restricted access and retention.

See [database setup](../README.md#database-setup) for separate development and test instances.
