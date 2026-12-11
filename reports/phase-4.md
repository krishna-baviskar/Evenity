# Phase 4 transactional booking and inventory

Verified locally on 11 December 2026 on Windows with Node.js 26.5.0, npm 11.17.0, Prisma 7.10.1, PostgreSQL 18.7 and Vitest 4.1.12. Phase 4 started from the Phase 3 tip at `24fd4f0`.

## Implementation summary

| Method and path                  | Access                    | Request            | Success                            |
| -------------------------------- | ------------------------- | ------------------ | ---------------------------------- |
| `POST /api/events/:id/book`      | Current customer or admin | `{ "tickets": 2 }` | `201` with `{ booking, event }`    |
| `POST /api/events/:id/add-seats` | Current admin             | `{ "seats": 50 }`  | `200` with the updated `{ event }` |

Both routes use the assessment's body fields and the existing bearer guard. Strict Zod schemas accept a whole count from 1 to 2,147,483,647 with an 8 KiB JSON cap. The guard rechecks the account and role. Booking uses the verified owner and returns the booking reference, persisted price and ticket fields, and current display metadata from the locked event. The HTTP receipt excludes account data. [OpenAPI contract](../docs/openapi.yaml)

Booking requires an active event with a start strictly after the in-lock clock sample. A sold-out event and an excessive count both return `409 INSUFFICIENT_SEATS`. A started event returns `409 EVENT_ALREADY_STARTED`. An unknown or logically deleted event returns `404 EVENT_NOT_FOUND`. Invalid input, invalid or missing authentication, insufficient admin permissions and oversized bodies use the established `400`, `401`, `403` and `413` envelopes. An unexpected error returns the generic `500` with a request ID for the sanitized log.

Administrators can replenish any active event, including historical events. Replenishment checks the headroom and increases total capacity and availability equally. Overflow returns `409 INVENTORY_LIMIT_EXCEEDED`. Deletion returns `409 EVENT_HAS_ACTIVE_BOOKINGS` for confirmed bookings. Eligible deletion remains logical and retains cancelled history, the event UUID and current code. Partial event updates accept details such as price and schedule, and use the same event row to serialize against bookings. [Start-time decision](../docs/decisions/ADR-007-timezone-and-start-boundary.md) · [Deletion decision](../docs/decisions/ADR-006-event-deletion.md)

| Location                                                                          | Phase 4 changes                                                                                            |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `apps/api/prisma/`                                                                | `Booking` model, status enum, user and event relationships, three secondary indexes and one migration      |
| `apps/api/src/bookings/`                                                          | Router, validation, application service, persistence and business errors                                   |
| `apps/api/src/events/`, `apps/api/src/database.ts`, `apps/api/src/http/errors.ts` | Shared event lock, seat replenishment, deletion check, schema configuration and error responses            |
| `packages/contracts/src/index.d.ts`                                               | Booking and replenishment request types and the booking response                                           |
| `apps/api/tests/`                                                                 | Booking, inventory, storage, contention and identity tests, shared fixtures and expanded compiled workflow |
| `README.md`, `docs/`, `reports/phase-4.md`                                        | Setup, API and storage contracts, decisions, frontend state mapping, traceability and verification         |

## Transaction design

The Prisma interactive transaction runs at PostgreSQL `READ COMMITTED`. It acquires the active event first using `SELECT … FOR UPDATE` with the UUID as a parameter. The adapter sets the connection's search path to the configured schema, so the lock and the Prisma writes target the same tables. Booking samples the injected clock after the lock, checks eligibility and available seats, takes the current unit price, decrements the event and inserts the confirmed record. `201` follows commit. A waiting request reads the committed price, schedule, deletion state and inventory when it acquires the lock. [Transaction decision](../docs/decisions/ADR-004-transactional-booking.md)

Booking, replenishment and deletion use the explicit event lock. The existing event update acquires a conflicting lock as part of its conditional write. Future cancellation will lock the event before the booking row. The locked section uses local checks and database operations. Lock acquisition has a five-second PostgreSQL timeout per lock and Prisma's interactive transaction timeout is ten seconds. The API attempts the transaction once. A caller that loses the response can have an uncertain outcome.

`totalCapacity = seatsAvailable + sum(confirmed booking quantities)`. Event creation sets capacity and availability to the same value. Booking transfers quantity from availability to a confirmed record. Replenishment increments both counters together. PostgreSQL constrains `0 <= available_seats <= total_capacity` on each row. Transactions preserve the cross-table aggregate, which the integration tests recalculate from persisted bookings.

The migration adds UUID references with `ON DELETE RESTRICT` and `ON UPDATE RESTRICT`, integer quantity and unit price, bigint total, INR currency, `booked_at`, and a status-linked `cancelled_at`. The indexes support owner history order, event and status checks, and status queries. PostgreSQL enforces positive quantity, nonnegative prices, exact multiplication, valid status and cancellation timestamp consistency. JavaScript multiplies `bigint` operands and sends the total as decimal digits in a JSON string. The verified maximum is `"4611686014132420609"` paise. A free booking returns `"0"`. [Database design](../docs/DATABASE.md) · [Money decision](../docs/decisions/ADR-005-money.md)

The rollback test creates a test-only trigger in its temporary schema. The trigger raises only when it observes the seat decrement during the booking insert. The test verified the original inventory, zero booking rows, a sanitized `500` and log, and a successful reservation after removing the trigger. [Rollback and storage tests](../apps/api/tests/booking-storage.db.test.ts)

## Verification evidence

| Command or check                                                                                         | Exit | Total | Passed | Failed | Skipped | Scope                                                                        |
| -------------------------------------------------------------------------------------------------------- | ---: | ----: | -----: | -----: | ------: | ---------------------------------------------------------------------------- |
| `npm.cmd exec --workspace @evenity/api -- prisma validate`                                               |    0 |     — |      — |      — |       — | Prisma schema                                                                |
| `npm.cmd run db:generate`                                                                                |    0 |     — |      — |      — |       — | Prisma Client 7.10.1                                                         |
| Phase 3 `prisma migrate deploy`                                                                          |    0 |     — |      — |      — |       — | Three migrations from `24fd4f0` on a temporary schema                        |
| Phase 4 `prisma migrate deploy`                                                                          |    0 |     — |      — |      — |       — | Applied only `20261211000300_create_bookings` on the existing schema         |
| Phase 4 `prisma migrate status`                                                                          |    0 |     — |      — |      — |       — | Four migrations recorded, schema up to date                                  |
| `npm.cmd test`                                                                                           |    0 |    77 |     77 |      0 |       0 | Ordinary and isolated HTTP tests                                             |
| `npm.cmd run test:db`                                                                                    |    0 |   215 |    215 |      0 |       0 | PostgreSQL integration                                                       |
| `node --env-file-if-exists=.env ./node_modules/vitest/vitest.mjs run --config vitest.coverage.config.ts` |    0 |   292 |    292 |      0 |       0 | Full combined regression                                                     |
| `npm.cmd run test:db -- apps/api/tests/bookings-concurrency.db.test.ts`                                  |    0 |    10 |     10 |      0 |       0 | Observed row contention                                                      |
| `npm.cmd run test:db -- apps/api/tests/booking-storage.db.test.ts -t 'rolls back the seat decrement'`    |    0 |    12 |      1 |      0 |      11 | Rollback filter selected one test. All storage cases ran in the full suites. |
| `npm.cmd run test:coverage`                                                                              |    0 |   292 |    292 |      0 |       0 | Combined regression with V8 coverage                                         |
| `npm.cmd run format:check`                                                                               |    0 |     — |      — |      — |       — | Prettier across the repository                                               |
| `npm.cmd run lint`                                                                                       |    0 |     — |      — |      — |       — | ESLint                                                                       |
| `npm.cmd run typecheck`                                                                                  |    0 |     — |      — |      — |       — | Strict TypeScript across workspaces and tests                                |
| `npm.cmd run build`                                                                                      |    0 |     — |      — |      — |       — | API and Vite production builds                                               |
| `node --env-file-if-exists=.env apps/api/tests/events.smoke.ts`                                          |    0 |     — |      — |      — |       — | Compiled operator and Express API with isolated PostgreSQL                   |
| OpenAPI and Markdown link checks                                                                         |    0 |     — |      — |      — |       — | YAML, 9 operations, 118 local references and local document targets          |
| Credential and Git checks                                                                                |    0 |     — |      — |      — |       — | Phase 4 patches, whitespace and commit trailers                              |

All 207 prior cases passed. Phase 4 added five ordinary tests and 80 PostgreSQL tests. The test harness uses `evenity_test` on loopback and deploys migrations in a generated schema per suite. The upgrade check deployed the migration files and schema from the Phase 3 commit first, inserted user and event fixtures, and then used the current Prisma configuration to deploy Phase 4. It compared both retained rows, confirmed an empty initial `bookings` table, checked the four recorded migrations and verified the primary and secondary booking indexes. The temporary schema and baseline copy were removed.

The compiled smoke workflow provisioned an administrator, registered two customers and authenticated all three. It exercised the existing management and discovery routes, then booked two tickets from a three-seat event for `70000` paise. It verified persistence and one available seat, rejected an excessive request and a customer replenishment, then increased capacity to five and availability to three. The two concurrent requests for two tickets each yielded one confirmation and one conflict. PostgreSQL retained four confirmed tickets and one available seat. Repricing preserved the initial booking, and deletion with confirmed bookings returned `409`. The separate integration test verified rollback. [Compiled smoke script](../apps/api/tests/events.smoke.ts)

### Coverage

| V8 scope               |        Lines |   Branches |  Functions |   Statements |
| ---------------------- | -----------: | ---------: | ---------: | -----------: |
| Booking module         | 100% (21/21) | 100% (8/8) | 100% (5/5) | 100% (24/24) |
| Event module           |       99.07% |     97.95% |     96.66% |       99.15% |
| Handwritten API source |       89.85% |     86.50% |     91.02% |       90.15% |

The V8 suite measures in-process API code. The compiled server and operator entry points run separately. Local JUnit results are generated in `reports/test-results/`. V8 artifacts are generated in `reports/coverage/`.

The storage run initially surfaced two assertions that assumed which overlapping price constraint would be reported first and one that assumed a generic foreign-key SQLSTATE for `RESTRICT`. The final tests check the rejection and the applicable constraint outcomes on PostgreSQL 18. Strict typechecking identified two untyped smoke assertions, which were replaced with full response assertions and rerun successfully.

## Concurrency evidence

Each scenario holds an event row lock on an independent PostgreSQL connection. Each HTTP request enters the lock queue before the test submits the next. The test observes distinct waiter sessions in the PostgreSQL blocking chain with `pg_locks` and `pg_blocking_pids`, scoped to the event table in the test schema. It releases the gate and waits for all requests before checking the database. [Contention tests](../apps/api/tests/bookings-concurrency.db.test.ts) · [Lock fixture](../apps/api/tests/test-event-lock.ts)

| Scenario                   | Initial capacity | Initial available | Requests | Requested operations                                     | Bookings confirmed | Bookings rejected | Confirmed tickets | Final capacity | Final available | Invariant |
| -------------------------- | ---------------: | ----------------: | -------: | -------------------------------------------------------- | -----------------: | ----------------: | ----------------: | -------------: | --------------: | --------- |
| A · Last ticket            |                1 |                 1 |        3 | Book 1, 1, 1                                             |                  1 |                 2 |                 1 |              1 |               0 | Holds     |
| B · Overlapping quantities |               10 |                10 |        3 | Book 6, 6, 4                                             |                  2 |                 1 |                10 |             10 |               0 | Holds     |
| C · Sufficient inventory   |               12 |                12 |        3 | Book 2, 3, 4                                             |                  3 |                 0 |                 9 |             12 |               3 | Holds     |
| D · Book and add seats     |                5 |                 5 |        2 | Book 3, add 4                                            |                  1 |                 0 |                 3 |              9 |               6 | Holds     |
| E · Two administrators     |                3 |                 3 |        2 | Add 2 and 5, both accepted                               |                  0 |                 0 |                 0 |             10 |              10 | Holds     |
| E · Capacity ceiling       |    2,147,483,644 |     2,147,483,644 |        2 | Add 2 and 2, second conflicts                            |                  0 |                 0 |                 0 |  2,147,483,646 |   2,147,483,646 | Holds     |
| F · Delete first           |                4 |                 4 |        2 | Delete, then book 2 with `404`                           |                  0 |                 1 |                 0 |              4 |               4 | Holds     |
| F · Book first             |                4 |                 4 |        2 | Book 2, then delete with `409`                           |                  1 |                 0 |                 2 |              4 |               2 | Holds     |
| G · Reprice first          |                4 |                 4 |        2 | Set price to 38,000 paise, then book 2 for 76,000        |                  1 |                 0 |                 2 |              4 |               2 | Holds     |
| H · Reschedule first       |                4 |                 4 |        2 | Set start to the current instant, then book 2 with `409` |                  0 |                 1 |                 0 |              4 |               4 | Holds     |

The clock-boundary test held the event lock for a two-seat event until the one-ticket request was blocked, advanced the injected time to the exact start, then released the lock. The request returned `409`, with two available seats and zero bookings. [Booking time tests](../apps/api/tests/bookings.db.test.ts)

## TDD evidence

Each RED run exited `1` with the intended HTTP mismatch. Each GREEN commit is the direct child of its RED commit.

| Behavior                                       | RED       | Observed failure                                                                    | GREEN     | GREEN verification                                                         |
| ---------------------------------------------- | --------- | ----------------------------------------------------------------------------------- | --------- | -------------------------------------------------------------------------- |
| Confirm and persist the caller's booking       | `c81db37` | Booking returned `404` instead of `201`.                                            | `5fbadfa` | 1 focused booking test, 50 event DB tests, 72 ordinary tests and typecheck |
| Check start time after obtaining the lock      | `28cc049` | All four started or past cases returned `201` instead of `409`.                     | `2d431c3` | 35 PostgreSQL tests                                                        |
| Require sufficient current inventory           | `35de8dd` | Sold-out, excessive and stale-discovery attempts returned `500` instead of `409`.   | `e4e2fb9` | 17 PostgreSQL tests                                                        |
| Admin replenishes both counters                | `f91dc0c` | Add-seats returned `404` instead of `200`.                                          | `55906b6` | 30 PostgreSQL tests                                                        |
| Enforce the integer limit                      | `f756655` | The boundary addition passed and the next addition returned `500` instead of `409`. | `160c8fd` | 30 PostgreSQL tests                                                        |
| Protect confirmed bookings from event deletion | `45c4844` | Deletion returned `204` instead of `409`.                                           | `807538f` | 32 PostgreSQL tests                                                        |

`b71cf82` recorded passing contention regressions. `88b5c40` recorded input, authorization, price snapshot, constraint and rollback regressions. `cf7b71f` extracted the shared seat count validation and passed 34 ordinary and 58 PostgreSQL tests. `0b30b58` and `70006f5` verified the compiled flow and typed failure assertions. `962ab71` exercised the router's identity check in isolation and passed final combined and coverage runs. Phase 4 commits use the repository's exact Codex co-author trailer with two preceding empty lines. [Git workflow](../docs/GIT-WORKFLOW.md)

## Developer interview preparation

- A race condition occurs when the order of concurrent operations changes the outcome. Two callers can read one available seat and both see capacity to buy. A discovery result or a separate availability query can be stale by the time either caller writes.
- `SELECT … FOR UPDATE` locks the event row until commit or rollback. Under `READ COMMITTED`, a waiting booking reads the latest committed row when it obtains the lock. The second buyer of the last seat sees zero availability and receives `409`.
- The availability decrement and booking insert share one transaction and commit together. An insertion failure aborts the transaction and restores the original inventory. This holds even when the insertion observes the earlier seat decrement.
- Replenishment acquires the same event lock, checks the current capacity and increments both counters. A waiting administrator bases the next increment on the committed capacity, preserving both increments when there is room.
- A booking price snapshot records the price the caller agreed to at reservation time. Changing the event price governs later bookings and preserves the original unit price and total for history and the ticket receipt.
- Integer paise avoid decimal rounding, and the exact bigint product covers totals beyond JavaScript's safe numeric range. Decimal JSON strings carry that full amount to the client.
- Transaction isolation protects inventory. Request idempotency would also need a caller-scoped key that identifies a retry and returns the prior outcome. Two independently accepted requests can reserve two groups of tickets.
- The booking service samples the clock after obtaining the row lock. If the start arrives while a request is blocked, the clock comparison rejects it even when the event looked bookable at submission.

## Local status and next phase

The implementation and verification tip is `962ab71` on `main`. The Phase 4 documentation commit contains this report. The reviewed working tree is clean, with verification artifacts ignored and the commits local for developer review. `BOOK-01` to `BOOK-04`, `SEAT-01`, active event authorization and the Phase 4 concurrency guarantees are verified. Booking history and owner cancellation are ready to build on this model in Phase 5. Payment collection, request idempotency and the cinematic interface remain future work. [Traceability](../docs/TRACEABILITY.md) · [Frontend API states](../docs/3D-DESIGN.md)

The native Codex exporter check exited `1`. It matched 14 local rollout files, found six byte-identical ignored copies, deferred one active session and reported seven rollouts unavailable for export. Zero additional originals were ready to copy. Close the relevant sessions, rerun the native exporter, reconcile unavailable originals or permitted share links, and review allowed redactions before staging. The developer's AI reflection remains open. [Original session workflow](../prompts/README.md)
