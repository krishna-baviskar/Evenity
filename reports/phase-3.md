# Phase 3 event management, search and authorization

Verified locally on 11 December 2026 on Windows with Node.js 26.5.0, npm 11.17.0, Prisma 7.10.1, PostgreSQL 18.7 and Vitest 4.1.12.

## API and design decisions

| Method and path          | Access            | Success                                     |
| ------------------------ | ----------------- | ------------------------------------------- |
| `POST /api/events`       | Administrator     | `201` and `{ event }` with initial capacity |
| `GET /api/events`        | Customer or admin | `200` and `{ events }`                      |
| `GET /api/events/search` | Customer or admin | `200` and `{ events }`                      |
| `PUT /api/events/:id`    | Administrator     | `200` and the stored `{ event }`            |
| `DELETE /api/events/:id` | Administrator     | `204` with an empty body                    |

- All five routes reuse JWT signature and claim verification and reload the account and role from PostgreSQL. Missing, malformed, expired and incorrectly signed tokens receive `401 AUTHENTICATION_REQUIRED`. The same response covers removed accounts and stale role claims. Authenticated customers receive `403 INSUFFICIENT_PERMISSIONS` on the three writes.
- Creation requires a code, name, venue, category, scheduled time, price and available seats. The API trims text, lowercases categories and uppercases codes. The code format permits 1–64 ASCII letters, digits, dots, underscores and hyphens, starting with a letter or digit. The database enforces the canonical code format and uniqueness across active and deleted rows. The assessment’s example categories are supported alongside other nonblank categories.
- Price is an integer in INR paise. The allowed price and seat range is 0 to 2,147,483,647. Creation assigns the same initial value to availability and total capacity. Partial updates allow at least one supplied editable field and preserve UUID, creation time and inventory. Admins can create and reschedule historical events.
- A valid timestamp includes seconds, `Z` or an explicit offset, and up to three fractional digits. PostgreSQL stores `timestamptz(3)` and the API returns UTC. Both discovery routes require an active event starting strictly after the clock sample and order by start and UUID ascending.
- Search applies all filters together. Name and venue match trimmed case-insensitive literal substrings, including escaped SQL wildcard characters. Category matches its trimmed lowercase value exactly. Date bounds use inclusive `startDate` and exclusive `endDate`. Both price bounds are inclusive. Equal date bounds produce no results, and equal price bounds match an exact price. Empty search returns all upcoming active events. Query values use decimal digits for prices and percent encoding for offsets with a literal plus sign.
- Updates and deletion are atomic writes guarded by the row’s active state. Deletion retains the row, reserves its current code and hides it from both discovery routes. Unknown or deleted IDs return `404 EVENT_NOT_FOUND` on update or deletion, including deletion retries. A conflicting code maps to `409 EVENT_CODE_CONFLICT` and preserves both affected rows.
- Invalid IDs, bodies and queries return `400`. The JSON cap for creation and update is 8 KiB, with `413` for larger bodies. Unexpected persistence errors return the generic `500` envelope and an `X-Request-ID` matched by a sanitized log. Cross-origin browser requests use the configured origin and supported HTTP methods. [OpenAPI specification](../docs/openapi.yaml) · [Architecture](../docs/ARCHITECTURE.md)

## Database migrations

| Migration                              | Verified change                                                                                  |
| -------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `20261211000000_create_users`          | Existing user table, default customer role and unique email index                                |
| `20261211000100_create_events`         | UUID event table, UTC instants, unique canonical codes and checks on required text and inventory |
| `20261211000200_index_upcoming_events` | Partial B-tree index on `(starts_at, id)` for active rows                                        |

Integration suites migrated fresh schemas using the loopback `evenity_test` database and role. The upgrade verification started with the Phase 2 schema and a user fixture, recorded the baseline, applied the two Phase 3 migrations and checked migration status. The user row was unchanged. PostgreSQL’s catalog showed the code unique index and the partial active-event index. Every check used a generated schema that the fixture dropped after use. [PostgreSQL design](../docs/DATABASE.md) · [Migration and test setup](../README.md#database-setup)

The contention test held a table lock until PostgreSQL reported two distinct backend sessions waiting to insert the same code. Releasing the lock produced one `201` and one `409`, with one persisted row. A second test held a deleted-row update open, observed a blocked API update on a separate connection, then committed deletion. The waiting update received `404`. The stored event preserved its previous details.

## Request and response examples

An administrator sends `POST /api/events` with JSON and a bearer token.

```json
{
  "eventCode": " blue-01 ",
  "name": "Blue Hour",
  "venue": "River Hall",
  "category": "Concert",
  "dateTime": "2030-08-23T19:30:00+05:30",
  "ticketPriceMinor": 35000,
  "seatsAvailable": 45
}
```

The `201 Created` response contains the stored public fields.

```json
{
  "event": {
    "id": "2c59911f-b286-4b49-921c-7e63d41a1c0d",
    "eventCode": "BLUE-01",
    "name": "Blue Hour",
    "venue": "River Hall",
    "category": "concert",
    "dateTime": "2030-08-23T14:00:00.000Z",
    "ticketPriceMinor": 35000,
    "seatsAvailable": 45,
    "totalCapacity": 45,
    "createdAt": "2026-12-11T00:00:00.000Z",
    "updatedAt": "2026-12-11T00:00:00.000Z"
  }
}
```

A customer or administrator may combine filters in a single authenticated request.

```http
GET /api/events/search?name=blue&venue=river&category=concert&startDate=2030-08-23T13%3A00%3A00Z&endDate=2030-08-23T16%3A00%3A00Z&minPrice=0&maxPrice=40000
Authorization: Bearer <access-token>
```

Listing and search return an `events` array containing the event shape above. A search after deleting the only match returns `200` with `{"events": []}`. An administrator can send `{"name": "Blue Hour Encore", "ticketPriceMinor": 36000}` to `PUT /api/events/{id}`. A conflicting event code returns this `409` response on creation or update.

```json
{
  "error": {
    "code": "EVENT_CODE_CONFLICT",
    "message": "An event with this code already exists."
  }
}
```

## Verification

| Command or check                                                                                                | Exit | Executed | Passed | Failed | Skipped | Scope                                                                 |
| --------------------------------------------------------------------------------------------------------------- | ---: | -------: | -----: | -----: | ------: | --------------------------------------------------------------------- |
| `npm.cmd ls --all --depth=0`                                                                                    |    0 |        — |      — |      — |       — | Workspace dependency installation verified with no new dependencies   |
| `node --env-file-if-exists=.env node_modules/prisma/build/index.js validate --config apps/api/prisma.config.ts` |    0 |        — |      — |      — |       — | Prisma schema                                                         |
| `npm.cmd run db:generate`                                                                                       |    0 |        — |      — |      — |       — | Generated Prisma client                                               |
| Isolated Prisma upgrade and migration status                                                                    |    0 |        — |      — |      — |       — | Phase 2 row preservation and both Phase 3 indexes                     |
| `npm.cmd test`                                                                                                  |    0 |       72 |     72 |      0 |       0 | Ordinary suite, including 30 event input tests                        |
| `npm.cmd run test:db`                                                                                           |    0 |      135 |    135 |      0 |       0 | 98 event integration tests and 37 existing DB tests                   |
| `npm.cmd run test:coverage`                                                                                     |    0 |      207 |    207 |      0 |       0 | Combined ordinary and PostgreSQL suites with V8 coverage              |
| Focused PostgreSQL concurrency run                                                                              |    0 |        2 |      2 |      0 |      39 | Duplicate insert and deletion versus update                           |
| `npm.cmd run format:check`                                                                                      |    0 |        — |      — |      — |       — | Prettier across the repository                                        |
| `npm.cmd run lint`                                                                                              |    0 |        — |      — |      — |       — | ESLint                                                                |
| `npm.cmd run typecheck`                                                                                         |    0 |        — |      — |      — |       — | Strict TypeScript across tools, API, tests, web and contracts         |
| `npm.cmd run build`                                                                                             |    0 |        — |      — |      — |       — | Compiled Express API and Vite production build                        |
| `node --env-file-if-exists=.env apps/api/tests/events.smoke.ts`                                                 |    0 |        — |      — |      — |       — | Compiled operator and API, with isolated PostgreSQL                   |
| OpenAPI inspection                                                                                              |    0 |        — |      — |      — |       — | YAML, schema patterns, local references, operations and statuses      |
| Credential scan and Git inspection                                                                              |    0 |        — |      — |      — |       — | Phase 3 change set, commit patches, whitespace and co-author trailers |

The focused concurrency run selected two tests in the creation and management files with `-t concurrent`. The 39 other cases in those files ran in the full database and combined suites. The original ordinary and database suites contributed 77 passing cases. JUnit reports and V8 artifacts are generated in `reports/test-results/` and `reports/coverage/`. Initial lint found an unused projection variable that the separate projection refactor removed. Intermediate type checks found fixture and smoke-response typing errors that were corrected before the final verification.

The compiled smoke script provisioned an administrator through the operator command, registered a customer and authenticated both. The admin created an event and a separate peer. Duplicate creation returned `409` and customer creation returned `403`. The customer listed both events and combined all seven search parameters to retrieve one. The admin changed its name and price while preserving capacity, and a conflicting update returned `409` with the accepted changes intact. The admin deleted the event and received `204`. The subsequent list contained the peer, the search returned an empty array and PostgreSQL retained the deleted row. The script stopped the process and closed the generated schema. [Compiled smoke script](../apps/api/tests/events.smoke.ts)

### Coverage

| V8 scope               |  Lines | Branches | Functions | Statements |
| ---------------------- | -----: | -------: | --------: | ---------: |
| Event module           | 98.82% |   97.67% |    95.83% |     98.94% |
| Authentication module  | 94.33% |   92.06% |    89.65% |     94.64% |
| Handwritten API source | 87.87% |   84.83% |    89.39% |     88.21% |

The in-process event tests inject a clock. The default clock path is exercised in the compiled workflow outside Vitest instrumentation. The compiled server and operator entry points also run outside that instrumentation. Auth runtime exception propagation, the limiter’s address-capacity branch and the shared handler’s already-sent response path remain uncovered. The coverage configuration includes handwritten API source and excludes generated Prisma code.

## RED and GREEN evidence

Each RED run exited `1`. Each GREEN commit is the direct child of its RED commit and records passing target and regression checks.

| Behavior                               | RED       | Observed failure                                                                                        | GREEN     |
| -------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------- | --------- |
| Administrator creation and persistence | `02bdad1` | Creation expected `201` and received `404`                                                              | `8e14bcd` |
| Duplicate creation                     | `6555ad9` | Expected `409` and received `500`. Concurrent status pair was `201` and `500`                           | `eeccea7` |
| Upcoming listing                       | `c212121` | Both GET tests expected `200` and received `404`                                                        | `bf9992e` |
| Text search and query validation       | `ddd5010` | The missing route returned `404` in all 16 `200` or `400` cases                                         | `9dcaabf` |
| Category, date and price search        | `84416e2` | All 22 valid filter sets got `400`. Ten malformed-input cases already passed                            | `5a062ec` |
| Administrator update                   | `ff0c588` | Missing route returned `404` for `200`, `400` and `403` cases, and lacked the expected JSON `404` error | `e26ee65` |
| Duplicate update                       | `23629fc` | Expected `409` and received `500`                                                                       | `0984525` |
| Logical deletion                       | `08b907d` | Five cases expected `204`, `400` or `403` and received `404`                                            | `ee84d85` |
| Browser preflight for event writes     | `f448319` | Both preflights lacked `PUT` and `DELETE` in `Access-Control-Allow-Methods`                             | `953d581` |

The existing guard passed the missing-token cases during the update and deletion RED runs. The passing validation and constraint cases are recorded at `bbcb97c`. The projection refactor at `302cf10` retained the public response shape, and `20fd260` recorded passing JWT and database conflict regressions. Commit `4050773` records the independently verified compiled smoke check. [Git workflow](../docs/GIT-WORKFLOW.md)

## Files and traceability

| Location                                       | Phase 3 changes                                                                         |
| ---------------------------------------------- | --------------------------------------------------------------------------------------- |
| `apps/api/prisma/`                             | Event model, storage checks and partial-index migrations                                |
| `apps/api/src/events/`                         | Router, validation, repository and domain errors                                        |
| `apps/api/src/app.ts` and `apps/api/src/http/` | Router wiring, CORS methods and shared error responses                                  |
| `packages/contracts/src/index.d.ts`            | Event request, event response and discovery types                                       |
| `apps/api/tests/`                              | Event input, HTTP and PostgreSQL cases, browser preflights, fixtures and compiled smoke |
| `README.md`, `docs/` and `reports/phase-3.md`  | API and setup, OpenAPI, architecture, five ADRs, traceability, test plan and evidence   |

`EVT-01` through `EVT-05` and `SEARCH-01` through `SEARCH-05` are implemented and verified. `AUTH-03` is verified for the five event endpoints and `AUTH-04` for event creation, update and deletion. Booking-route access and add-seats authorization stay pending. [Traceability matrix](../docs/TRACEABILITY.md)

## Interview explanations

- A unique index makes PostgreSQL the authority for event codes. Concurrent requests may both arrive before either insert is committed. The index allows one committed row and causes the other attempt to receive a known constraint error that the repository translates to `409`.
- Search builds one parameterized query with independent AND predicates. Combining category, a date range and a price ceiling progressively restricts the same upcoming event set. The partial start-time index gives PostgreSQL an ordered path through active records when that plan fits the data.
- UTC instants let clients in different timezones submit the same schedule and get the same discovery boundaries. The injected clock makes the exact-start rule testable.
- Authorization runs on the server so every caller, including a direct HTTP client, passes the same token and role checks. Reloading the account enforces its current role.
- Logical deletion preserves an immutable event UUID and the retained row for later booking history. The lookup and write predicates still remove it from discovery and prevent ordinary changes.
- The two counters define the inventory that the booking transaction will lock. A later booking can decrement availability and insert a record with a price snapshot in one transaction. A later cancellation can restore seats in that same transaction model. Event price changes will apply to future sales and preserve stored snapshots. Rescheduling changes the start used by the future eligibility checks.

## Local status and remaining work

The event API and its test suite are ready for Phase 4’s booking and inventory work. The future transaction will enforce booking eligibility, availability, ownership and rollback, and preserve prices after an event is updated. Discovery returns the full matching collection. Production-scale search benchmarking remains open. The frontend remains a buildable shell.

The local release is on `main`. The working tree is clean with generated verification artifacts and raw transcripts ignored. The credential scan found no matches for configured local secrets, private key blocks or token patterns in the Phase 3 changes. Publication is pending developer review.

The native exporter copied six available originals to the ignored `prompts/codex/` directory and verified their SHA-256 hashes. Its exit code was `1` with one active session deferred and five rollouts unavailable for copying. After the sessions close, rerun the exporter and reconcile any remaining unavailable originals or permitted share links. Review the exports for the assessment’s permitted redactions before staging. The developer reflection remains open. [Original session workflow](../prompts/README.md)
