# Phase 6 · Functional React application and booking integrity

## Functional application

| Route                                         | Workflow                                                                      | API                                                                           |
| --------------------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `/`                                           | Public landing, experience categories and booking guidance                    | Category links open authenticated discovery                                   |
| `/register`, `/login`                         | Customer registration, password confirmation, login and role-aware navigation | `POST /api/auth/register`, `POST /api/auth/login`                             |
| `/events`                                     | Upcoming events, combined filters, availability and prices                    | `GET /api/events`, `GET /api/events/search`                                   |
| `/events/:eventId`, `/book/:eventId`          | Refreshed event detail, quantity, estimate, confirmation and receipt          | `GET /api/events`, `POST /api/events/:id/book`                                |
| `/bookings`                                   | Owner-scoped tickets, history filters and eligible cancellation               | `GET /api/bookings/me`, `POST /api/bookings/:id/cancel`                       |
| `/admin`, `/admin/events`                     | Upcoming event inventory, replenishment and deletion                          | `GET /api/events`, `POST /api/events/:id/add-seats`, `DELETE /api/events/:id` |
| `/admin/events/new`, `/admin/events/:id/edit` | Event creation and partial updates                                            | `POST /api/events`, `GET /api/events`, `PUT /api/events/:id`                  |

Discovery, checkout, and the wallet use the API’s actual event and booking data. Administrators manage upcoming active events through the same discovery contract. Edit requests carry changed fields only. Seat additions use a delta. Deletion removes an event from discovery while retaining cancelled tickets. [Assessment matrix](../docs/TRACEABILITY.md) · [Setup and workflows](../README.md#using-the-application)

## Engineering architecture

React Router guards navigation and lazy-loads protected routes. A route error boundary keeps the surrounding navigation available. The typed HTTP client validates response envelopes, sends credentials on protected operations and turns service codes into safe messages. The session provider keeps the bearer token in memory. A reload requires signing in again. Logout and a protected `401` clear the private query cache. Express independently checks the token, current identity and role. [Architecture](../docs/ARCHITECTURE.md#http-and-frontend-integration) · [Session provider](../apps/web/src/auth/session.tsx)

TanStack Query keys include the account and request filters. Event details project from a fresh upcoming list. Search stores its editable values in the URL and aborts obsolete reads. Mutations refresh the affected event and wallet queries after the server responds. Local form and presentation state stays with the relevant route. Form dates use the labelled browser timezone and convert to UTC. Search includes the starting date, excludes the ending date and uses inclusive price bounds. When a local clock repeats a time, a newly entered value uses the browser’s earlier occurrence. An unchanged edit retains its stored instant. [Queries and refresh](../apps/web/src/lib/server-state.ts) · [Time conversion](../apps/web/src/lib/time.tsx)

The checkout multiplies paise with BigInt and formats the committed decimal string using Indian digit grouping. The verified maximum `4611686014132420609` formats as **₹46,11,68,60,14,13,24,206.09**. A repriced booking displays the committed amount and explains the difference from the estimate. Wallet amounts remain the recorded booking-time prices alongside current event metadata. [Money test](../apps/web/tests/money.test.ts) · [Money decision](../docs/decisions/ADR-005-money.md)

## Booking Integrity Engine

The booking workflow blocks repeated submissions synchronously while an intent is pending and keeps a confirmed or uncertain intent closed in that checkout. It makes one write per accepted confirmation. A transport failure, timeout, malformed success or potentially ambiguous service failure prompts a fresh wallet read. The user sees an uncertain result and can inspect their tickets. History can show recent reservations, while identical purchases may be indistinguishable. Cancellation reconciles the known reference against current history before claiming a recovered cancellation. [Booking workflow](../apps/web/src/bookings/useBookingWorkflow.ts) · [Cancellation workflow](../apps/web/src/bookings/WalletPage.tsx)

Request idempotency is deferred. A separate request from another checkout, browser tab or client can create another booking. Durable replay needs a version-controlled migration, account and operation scoped uniqueness, an atomic recording strategy and an explicit retention contract. The existing server serializes inventory writes and commits booking rows and seat counters together. Cancellation prevents a second restoration for the same reservation. [Transaction decision](../docs/decisions/ADR-004-transactional-booking.md)

The operator audit uses one read-only `REPEATABLE READ` snapshot. It reconciles capacity with available and confirmed ticket counts, validates price products, booking status and timestamps, and checks event and owner references. It returns versioned JSON, leaving all records in place. The audit covers committed data visible in its snapshot. [Command and output](../docs/DATABASE.md#read-only-booking-integrity-audit) · [PostgreSQL audit tests](../apps/api/tests/booking-integrity.db.test.ts)

## Verification

Local environment used Node.js 26.5.0, npm 11.17.0, PostgreSQL 18.7 and Microsoft Edge 158.0.4370.61. The test role and database were both `evenity_test` on loopback. Every Playwright case applied the existing migrations to a separate schema. The final PostgreSQL check found zero generated test schemas remaining.

| Command or check                                                                                       |   Exit | Observed result                                                                                                                             |
| ------------------------------------------------------------------------------------------------------ | -----: | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm.cmd ci --no-audit --no-fund`                                                                      |      0 | 659 packages installed. npm reported deprecated transitive packages and pending install-script approvals.                                   |
| `npm.cmd run db:generate`                                                                              |      0 | Prisma Client 7.10.1 generated after the clean install.                                                                                     |
| `node --env-file-if-exists=../../.env ../../node_modules/prisma/build/index.js validate` in `apps/api` |      0 | Prisma schema valid.                                                                                                                        |
| `git diff --exit-code 5d7f86e -- apps/api/prisma apps/api/prisma.config.ts docs/openapi.yaml`          |      0 | Phase 5 schema, migrations and OpenAPI contract still apply.                                                                                |
| `node node_modules/vitest/vitest.mjs run`                                                              |      0 | 102 passed, 0 failed, 0 skipped. 77 API unit and HTTP tests and 25 frontend tests.                                                          |
| `npm.cmd run test:db`                                                                                  |      0 | 250 passed, 0 failed, 0 skipped. Includes two audit tests.                                                                                  |
| `npm.cmd run test:coverage`                                                                            |      0 | 352 passed, 0 failed, 0 skipped, including all 325 Phase 5 tests.                                                                           |
| `npm.cmd run build`                                                                                    |      0 | Compiled Express and Vite. Vite emitted separate discovery, checkout, wallet and administrator chunks.                                      |
| `npm.cmd run test:e2e` with `EVENITY_BROWSER=msedge`                                                   |      0 | 6 passed, 0 failed, 0 skipped against both builds and live PostgreSQL.                                                                      |
| `node --env-file-if-exists=.env apps/api/tests/events.smoke.ts`                                        |      0 | All eleven assessment routes passed against the compiled API.                                                                               |
| `npm.cmd run typecheck`, `npm.cmd run lint`                                                            | 0 each | Strict TypeScript and ESLint passed across the workspace.                                                                                   |
| `npm.cmd run format:check`                                                                             |      0 | Prettier passed for the tracked project.                                                                                                    |
| Credential scan and PostgreSQL cleanup check                                                           | 0 each | No matches for configured local secrets or common key patterns in tracked files and the browser bundle. Zero generated test schemas remain. |
| Codex exporter `-CheckOnly`                                                                            |      1 | Unresolved source access, differing copies and the active session. See final status.                                                        |

The audit command also returned exit `2` with a generic diagnostic when run with an invalid connection value. The isolated integration tests verified its JSON and exits `0` and `1`. A loopback development smoke check exited `0` after Vite served the SPA and proxied the running Express health endpoint. All relative links in the seven updated project documents resolved in the workspace.

### Coverage

| Scope                                           |        Line coverage |  Branch coverage |
| ----------------------------------------------- | -------------------: | ---------------: |
| Combined handwritten API and web                | 88.53% (1,050/1,186) | 78.13% (686/878) |
| Handwritten React application                   |     89.22% (662/742) | 75.71% (483/638) |
| Handwritten API including the new operator code |     87.39% (388/444) | 84.58% (203/240) |
| Phase 5 handwritten API footprint               |     91.29% (388/425) | 87.50% (203/232) |

V8 captures the Vitest process. The standalone audit and admin commands run in subprocesses in their integration tests. The Playwright suite exercises production bundles separately. The unit, database, combined and browser JUnit reports are generated under `reports/test-results/`.

### Browser and accessibility evidence

Playwright verified customer registration, login, combined search, ticket confirmation, wallet cancellation and restored availability. It verified administrator publication, editing, replenishment, blocked deletion with a confirmed ticket, successful deletion after its owner cancelled and retained wallet history. It also verified protected navigation, expired sessions, sold-out controls, and a real booking conflict. The lost-response case forwarded the booking to Express, discarded the successful HTTP response, and found one committed ticket in the wallet and database. [Playwright tests](../tests/e2e/evenity.spec.ts)

Eleven axe scans reported zero violations for the WCAG 2.0 and 2.1 A and AA tags used by the suite. Keyboard tests checked skip navigation, form entry, dialog Escape and restored focus. All browser runs disabled WebGL. The suite checked reduced motion and horizontal overflow at 390 px and 768 px, with the primary journeys at 1440 px. This evidence covers the automated checks in Edge. [Browser configuration](../playwright.config.ts)

## Visual evidence

Playwright captured these images using the compiled app and isolated test fixtures in commit `1d5e712`. The final build exercised the same views.

| Desktop                 | Capture                                                                                                   |
| ----------------------- | --------------------------------------------------------------------------------------------------------- |
| Landing                 | [Beyond the entrance](../docs/screenshots/landing.png)                                                    |
| Registration            | [Create your account](../docs/screenshots/registration.png)                                               |
| Login                   | [Sign in](../docs/screenshots/login.png)                                                                  |
| Customer discovery      | [Upcoming events and filters](../docs/screenshots/discovery.png)                                          |
| Booking review          | [Review your booking](../docs/screenshots/booking.png)                                                    |
| Committed ticket        | [Booking confirmed](../docs/screenshots/ticket.png)                                                       |
| Personal wallet         | [My Bookings](../docs/screenshots/wallet.png)                                                             |
| Administrator dashboard | [Command centre](../docs/screenshots/admin.png)                                                           |
| Event creation          | [Create event](../docs/screenshots/admin-create.png)                                                      |
| Mobile                  | [Landing](../docs/screenshots/mobile-landing.png) · [Discovery](../docs/screenshots/mobile-discovery.png) |

## TDD evidence

| Behavior                       | RED       | Observed failure                                                                              | GREEN     |
| ------------------------------ | --------- | --------------------------------------------------------------------------------------------- | --------- |
| Customer registration          | `b99c519` | Registration heading missing from the actual entry point                                      | `ad67677` |
| Sign-in and role navigation    | `c1f44fe` | Sign-in inputs and protected route behavior absent                                            | `88b5bc3` |
| Upcoming discovery and expiry  | `6d9ebc4` | No discovery request, loading state or expired-session response                               | `289ad5c` |
| Combined search                | `e8da9da` | Event filter form absent                                                                      | `b566c74` |
| Booking and uncertain outcome  | `7c1bedb` | Direct checkout route absent                                                                  | `8281597` |
| Wallet and cancellation        | `791279f` | Wallet route absent                                                                           | `4397eed` |
| Publish and edit events        | `8f45801` | Create control and manageable inventory rows absent                                           | `f7166f5` |
| Seat additions and deletion    | `82adbbc` | Add Seats and Delete controls absent                                                          | `3db7a31` |
| Public landing                 | `dd17474` | Hero content and category links absent                                                        | `206df16` |
| Read-only inventory audit      | `abe02ff` | Isolated fixtures reached the missing audit command                                           | `52e5459` |
| Route recovery and safe errors | `0fb83fc` | Render failure reached the router fallback and an invalid service code broke wallet rendering | `bb5074e` |

The duplicate-email and exact maximum-amount tests already passed when first run and were recorded as regression evidence. Browser regression and captures are in `1d5e712`. Refactor `52aad76` separated reusable booking transitions from the checkout view and kept all 102 unit and component tests green. The final compiled workflow and combined regression passed after that refactor.

## Future cinematic integration

The static landing includes the arena and category scene containers. The sign-in and signup surfaces expose a stage for the future entrance scene. The booking hook supports the virtual counter and first-person controls through quantity, review and submission states. Only the committed response triggers the confirmed ticket surface that can drive a future printer and 3D reveal. The reusable ticket card and history query provide the wallet data. The administrator form and dashboard can drive the avatar and holographic console from pending and committed responses. Versioned audit findings and verified Playwright scenarios provide data for the future Reliability Lab. [3D integration points](../docs/3D-DESIGN.md#phase-6-integration-points)

## Final status

- Branch `main` contains the verified Phase 6 application through `52aad76` and this evidence update. All mandatory React workflows have implementation and verification links. [Assessment traceability](../docs/TRACEABILITY.md)
- Optional integrity work includes the read-only audit and response-loss recovery. Durable replay, a historical admin listing and cinematic scenes remain future scope.
- The transcript inventory found 19 matching native sessions. Ten already matched ignored local copies, six sources could not be opened for a stable export, two existing copies differed from source, and one active session was deferred. The check preserved each original and existing copy. Tracked transcript exports and public share links remain outstanding. Finalize the active session after it closes, reconcile the two differences, and review originals for permitted redactions before publication. [AI history workflow](../prompts/README.md)
- The application provides the functional base for Phase 7. Assessment submission still requires the developer’s AI reflection, reviewed session evidence, and the chosen submission package. [My AI Usage](../README.md#my-ai-usage)
