<div align="center">

<img src="docs/logo/Cream-Gold Ticket Emblem on Navy.png" alt="Evenity logo" width="140" />

# Evenity

### Go Beyond. Go Live.

**An event ticket booking platform with immersive 3D venues, row-locked seat inventory and a full admin command centre.**
Built for Incubyte's TDD Kata.

<br />

[![Live Demo](https://img.shields.io/badge/Live_Demo-eveniity.vercel.app-F9CF73?style=for-the-badge&logo=vercel&logoColor=black&labelColor=050B18)](https://eveniity.vercel.app)
[![Docs](https://img.shields.io/badge/Docs-Engineering-F9CF73?style=for-the-badge&logo=readthedocs&logoColor=black&labelColor=050B18)](docs/README.md)

![Node.js](https://img.shields.io/badge/Node.js-24%20%7C%2026-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![npm](https://img.shields.io/badge/npm-11-CB3837?style=flat-square&logo=npm&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?style=flat-square&logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-Vite-61DAFB?style=flat-square&logo=react&logoColor=black)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-CSS-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-R3F-000000?style=flat-square&logo=threedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-API-000000?style=flat-square&logo=express&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-18-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-ORM-2D3748?style=flat-square&logo=prisma&logoColor=white)
![Vitest](https://img.shields.io/badge/Tested_with-Vitest-6E9F18?style=flat-square&logo=vitest&logoColor=white)
![Playwright](https://img.shields.io/badge/E2E-Playwright-2EAD33?style=flat-square&logo=playwright&logoColor=white)
![Methodology](https://img.shields.io/badge/Method-TDD-F9CF73?style=flat-square&labelColor=050B18)
![Accessibility](https://img.shields.io/badge/a11y-axe_scanned-8A2BE2?style=flat-square)

[Features](#-features) · [Screenshots](#-screenshots) · [Architecture](#-architecture) · [Quick start](#-quick-start) · [API](#-api-overview) · [Testing](#-testing) · [Documentation](#-documentation)

</div>

---

## ✨ Overview

Evenity lets customers **discover events, reserve general-admission tickets or assigned seats, preview their view in 3D, and reopen a digital pass**. Administrators **publish performances, design venues, manage inventory and operate gate check-in**.

The backend is a modular monolith (Express + PostgreSQL). Every booking runs inside a row-locked transaction, so the seat count customers see always matches the committed booking record.

> **Accessibility first.** Every 3D experience has a full Classic (non-WebGL) equivalent, verified with axe scans.

## 🎯 Features

<table>
<tr>
<td width="33%" valign="top">

### 🎟️ Customers

- Browse events as a guest
- Search by name, venue, category, date and price
- Filter by city, language, genre or performer
- Save **Favourites**
- Book by quantity or pick assigned seats
- Reopen digital passes in **My Bookings**
- Cancel before the event starts

</td>
<td width="33%" valign="top">

### 🛠️ Administrators

- **Command Centre** for events and inventory
- Publish events with seating layouts in one transaction
- 3D **Venue Builder** with live preview
- Add seats, reschedule, delete eligible events
- Reusable venues, halls and multi-showtime scheduling
- Gate check-in, analytics, CSV export, audit logs

</td>
<td width="33%" valign="top">

### 🧊 3D venue universe

- Six procedural venues: Cinema, Concert Arena, Theatre, Sports Stadium, Conference Auditorium, Open-Air Festival
- First-person seat sightlines
- 0–100 **View Quality** heatmaps
- Deterministic **Smart Seat Finder**
- Brushed-titanium 3D ticket pass
- Post-booking live showtime view

</td>
</tr>
</table>

<details>
<summary><b>💼 Commercial expansion (Phase 8)</b></summary>

<br />

- Seat-class pricing and server-clocked **5-minute seat holds**
- Food and beverage stock with concurrency control
- Promotional coupons and idempotent commercial orders
- HMAC-SHA256 sandbox payment verification with webhook deduplication
- Late-capture refund reconciliation without overselling
- PII-free signed **QR digital passes** with atomic single-entry check-in
- Verified reviews and persistent notifications
- Financial and reservation analytics, formula-sanitized CSV exports

</details>

## 📸 Screenshots

|                                                                3D Public Landing                                                                 |                                                            3D Cinema Seat Sightline                                                            |                                                      Post-Booking 3D Ticket Pass                                                      |
| :----------------------------------------------------------------------------------------------------------------------------------------------: | :--------------------------------------------------------------------------------------------------------------------------------------------: | :-----------------------------------------------------------------------------------------------------------------------------------: |
|        [![Public 3D landing](docs/screenshots/phase7/public-immersive-landing.png)](docs/screenshots/phase7/public-immersive-landing.png)        | [![First-person cinema seat view](docs/screenshots/phase7/cinema-first-person-seat.png)](docs/screenshots/phase7/cinema-first-person-seat.png) |      [![3D titanium ticket reveal](docs/screenshots/phase7/ticket-3d-reveal.png)](docs/screenshots/phase7/ticket-3d-reveal.png)       |
|                                                             **Live Seated Showtime**                                                             |                                                             **Live Seat Preview**                                                              |                                                          **Booking Review**                                                           |
| [![Post-booking live showtime 3D](docs/screenshots/phase7/post-booking-live-seat-3d.png)](docs/screenshots/phase7/post-booking-live-seat-3d.png) |        [![Live seat preview](docs/screenshots/reelhuaus/02-live-seat-preview.png)](docs/screenshots/reelhuaus/02-live-seat-preview.png)        |        [![Booking review](docs/screenshots/reelhuaus/04-booking-review.png)](docs/screenshots/reelhuaus/04-booking-review.png)        |
|                                                         **Classic Landing (WebGL off)**                                                          |                                                             **Customer Discovery**                                                             |                                                      **Admin 3D Venue Builder**                                                       |
|                             [![Evenity Classic landing](docs/screenshots/landing.png)](docs/screenshots/landing.png)                             |                [![Customer discovery](docs/screenshots/publication/discovery.png)](docs/screenshots/publication/discovery.png)                 | [![Administrator 3D venue builder](docs/screenshots/phase7/admin-venue-builder.png)](docs/screenshots/phase7/admin-venue-builder.png) |

Playwright captured both the WebGL-enabled scenes (including short WebM recordings) and the WebGL-disabled Classic views against isolated PostgreSQL fixtures.
[Phase 7 3D evidence](reports/phase-7.md#visual-evidence) · [Phase 6 Classic evidence](reports/phase-6.md#visual-evidence) · [Cinema visual gate](reports/cinema-visual-gate.md)

## 🏗️ Architecture

```mermaid
flowchart LR
  Guest[Browser] --> Web[React and Vite]
  Web --> API[Express modular monolith]
  API --> DB[(PostgreSQL)]
  Google[Google Identity Services] --> Web
  TMDB[TMDB metadata] --> CLI[Catalogue commands]
  CLI --> DB
```

| Location             | Role                                                       |
| -------------------- | ---------------------------------------------------------- |
| `apps/api`           | Express and TypeScript API                                 |
| `apps/web`           | React, TypeScript, Vite and Tailwind workspace             |
| `packages/contracts` | Shared HTTP contract types                                 |
| `docs`               | Requirements, design and test sequence                     |
| `prompts`            | Reviewed original AI history or assessment-permitted links |
| `reports`            | Verification summaries and generated test artifacts        |

Registration uses Prisma, Zod and Argon2id. More detail: [Architecture](docs/ARCHITECTURE.md) · [Tech stack](docs/TECH-STACK.md) · [Requirements](docs/REQUIREMENTS.md) · [Traceability](docs/TRACEABILITY.md) · [Test plan](docs/TDD-PLAN.md)

## 🚀 Quick start

**Prerequisites:** Node.js 24 or 26, npm 11, and PostgreSQL 18 (or Docker Desktop with Linux containers). CI uses Node.js 24.

### 1. Install

```powershell
if (!(Test-Path -LiteralPath .env)) { Copy-Item .env.example .env }
npm ci --no-audit
npm run db:generate
```

### 2. Generate the signing key

Writes `JWT_SECRET` into the ignored `.env` without displaying it.

```powershell
@'
import { randomBytes } from 'node:crypto';
import { appendFileSync, readFileSync } from 'node:fs';
const file = '.env';
if (!/^JWT_SECRET=/m.test(readFileSync(file, 'utf8'))) {
  appendFileSync(file, '\nJWT_SECRET=' + randomBytes(32).toString('base64url') + '\n');
}
'@ | node --input-type=module
```

### 3. Start PostgreSQL and migrate

Set distinct `POSTGRES_DEV_PASSWORD` and `POSTGRES_TEST_PASSWORD` values in `.env`, match them in `DATABASE_URL` and `TEST_DATABASE_URL` (percent-encode reserved characters), then:

```console
docker compose --profile test up -d --wait postgres postgres-test
node --env-file=.env --run db:migrate
```

<details>
<summary><b>Docker and native PostgreSQL details</b></summary>

<br />

The development database is `evenity_dev` on port `5432` with a persistent volume. The test service is `evenity_test` on port `5433` with temporary storage, separate credentials and a separate role. Both bind to loopback. Uncomment and update `TEST_DATABASE_URL` in `.env` to use the Compose test service. Reset only the test service with:

```console
docker compose --profile test rm --stop --force postgres-test
```

For a native PostgreSQL 18 install, provision `evenity_dev` and `evenity_test` on loopback with separate login roles. In a disposable local test instance:

```sql
CREATE ROLE evenity_test LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
\password evenity_test
CREATE DATABASE evenity_test OWNER evenity_test;
REVOKE CONNECT ON DATABASE evenity_test FROM PUBLIC;
```

Leave `TEST_DATABASE_URL` unset to use Testcontainers with Docker. The DB suite applies migrations to a temporary schema and drops it afterwards. See [PostgreSQL design](docs/DATABASE.md).

</details>

### 4. Run

In two separate terminals from the repository root:

```console
npm run dev:api
npm run dev:web
```

Open **http://127.0.0.1:5173**. Vite proxies `/api` to Express (`http://127.0.0.1:3000/api/health` by default; change with `API_PORT`).

### 5. Create an administrator

Run from a trusted operator terminal with access to the migrated database:

```powershell
$evenityPassword = Read-Host 'Administrator password' -AsSecureString
$env:EVENITY_ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', $evenityPassword).Password
try {
  node --env-file=.env --run admin:provision -- 'Operations Lead' 'operator@example.test'
} finally {
  Remove-Item Env:EVENITY_ADMIN_PASSWORD
  $evenityPassword.Dispose()
}
```

The command validates and normalizes the input and inserts an `ADMIN` with an Argon2id hash. An existing email exits with code `1` and leaves the original account untouched.

### Environment variables

| Variable               | Purpose                                                                       |
| ---------------------- | ----------------------------------------------------------------------------- |
| `DATABASE_URL`         | PostgreSQL connection for the API, migrations and operator command            |
| `TEST_DATABASE_URL`    | Loopback test database and role. Omit to use Testcontainers.                  |
| `JWT_SECRET`           | **Required.** Server-only key, at least 32 random bytes in unpadded base64url |
| `JWT_ISSUER`           | Token issuer. Defaults to `evenity`.                                          |
| `JWT_AUDIENCE`         | Token audience. Defaults to `evenity-api`.                                    |
| `JWT_LIFETIME_SECONDS` | Integer from 60 to 3600. Defaults to 900.                                     |
| `CORS_ALLOWED_ORIGIN`  | Optional exact origin for separate-origin hosting (HTTPS when deployed)       |
| `VITE_API_BASE_URL`    | Public API base for the Vite build, including `/api`. Defaults to `/api`.     |

A built SPA needs an HTML fallback for page routes and an API proxy for `/api`. See the [deployment guide](docs/DEPLOYMENT.md).

## 🧭 Using the app

1. **Create a customer account** and sign in. Search upcoming events. _From date_ includes that day's local midnight, _Before date_ excludes the day, and price limits are inclusive (rupees, up to two decimals).
2. **Book:** pick an event, choose a ticket count or seats, and review the total. Confirmation shows the booking reference and the price recorded at booking time. If a confirmation is lost, check **My Bookings** before booking again.
3. **Administer:** sign in as an admin to open the **Command Centre**. Publishing saves the event and its seats together. Confirmed bookings must be cancelled by their owners before an event can be deleted.
4. **Design a venue:** in **Create event → Seating layout**, choose **Concert arena** or **Conference auditorium**, pick general admission or assigned seating, and tune rows, seats, widths, room size and screen position in the live preview.
5. **Programme discovery:** in **Create event → Programme details**, publish city, language, genre, performer and synopsis. Customers can filter, sort, and save favourites; a preferred city persists per account in that browser.
6. **Experience the venue:** choose **View details → Experience venue** on any event card. [Example capture](docs/screenshots/discovery/venue-preview.png)

> Authentication lives in memory only. Reloading the tab requires signing in again, and signing out clears private query data.

If the dashboard shows **No upcoming events**, publish one in the Command Centre, then choose **Refresh events** in the customer tab. [Verified walkthrough](reports/event-publication.md#running-local-customer-dashboard)

## 🔌 API overview

All protected routes need `Authorization: Bearer <token>`. JSON bodies are limited to 8 KiB. Errors use `{ "error": { "code": "…", "message": "…" } }`.

| Area    | Method and path                                                                                   | Access            |
| ------- | ------------------------------------------------------------------------------------------------- | ----------------- |
| Auth    | `POST /api/auth/register` · `POST /api/auth/login`                                                | Public            |
| Events  | `GET /api/events` · `GET /api/events/search`                                                      | Customer or admin |
| Events  | `POST /api/events` · `PUT /api/events/:id` · `DELETE /api/events/:id` · `GET /api/events/managed` | Admin             |
| Seats   | `GET /api/events/:id/seats`                                                                       | Customer or admin |
| Seats   | `PUT /api/events/:id/venue` · `POST /api/events/:id/add-seats`                                    | Admin             |
| Booking | `POST /api/events/:id/book`                                                                       | Customer or admin |
| History | `GET /api/bookings/me` · `POST /api/bookings/:id/cancel`                                          | Booking owner     |

Full contract: [API reference](docs/API-REFERENCE.md) · [OpenAPI](docs/openapi.yaml) · [Schema](docs/DATABASE-SCHEMA.md)

<details>
<summary><b>Registration and login</b></summary>

<br />

`POST /api/auth/register`

```json
{
  "name": "Test Customer",
  "email": "Customer@example.test",
  "password": "sample-passphrase-for-registration"
}
```

The API trims the name (1–120 chars) and email (valid, max 254), lowercases the email, and keeps the password as supplied (15–128 UTF-16 code units). Extra fields such as `role` are rejected. Success returns `201` with the public user:

```json
{
  "user": {
    "id": "46ac7354-282c-441a-9a68-a96252b17bb8",
    "name": "Test Customer",
    "email": "customer@example.test",
    "role": "CUSTOMER"
  }
}
```

`POST /api/auth/login` returns `200` with `{ token, user }`. The middleware verifies the HS256 token, reloads the account and requires the stored role to match the signed role. Deleting an account or rotating the key invalidates tokens.

| Status and code                      | Meaning                                                            |
| ------------------------------------ | ------------------------------------------------------------------ |
| `400 INVALID_INPUT` / `INVALID_JSON` | Invalid fields or malformed JSON                                   |
| `401 INVALID_CREDENTIALS`            | Unknown account or wrong password (same message for both)          |
| `401 AUTHENTICATION_REQUIRED`        | Missing or invalid bearer credentials, or changed identity or role |
| `403 INSUFFICIENT_PERMISSIONS`       | Authenticated identity lacks the required role                     |
| `409 EMAIL_CONFLICT`                 | Email already registered                                           |
| `413 BODY_TOO_LARGE`                 | JSON body exceeds 8 KiB                                            |
| `429 RATE_LIMIT_EXCEEDED`            | Budget exceeded. `Retry-After` gives the wait in seconds.          |
| `500 INTERNAL_ERROR`                 | Generic failure. `X-Request-ID` correlates with the server log.    |

Each process allows 5 registrations and 10 logins per minute per socket address. Limits reset on restart and apply per replica.

</details>

<details>
<summary><b>Events and search</b></summary>

<br />

```json
{
  "eventCode": "BLUE-01",
  "name": "Blue Hour",
  "venue": "River Hall",
  "category": "Concert",
  "dateTime": "2030-08-23T19:30:00+05:30",
  "ticketPriceMinor": 35000,
  "seatsAvailable": 45
}
```

- Text is trimmed. Name, venue and category must be nonblank. Category is stored lowercase. Codes are uppercased, 1–64 ASCII letters, digits, dots, underscores or hyphens, starting with a letter or digit.
- Timestamps need seconds and an explicit `Z` or `±HH:MM` offset. Responses are UTC with millisecond precision.
- Prices are integer INR paise. Use `add-seats` to raise capacity.
- Discovery returns active events starting strictly in the future, sorted by start time then UUID.

| Query parameter        | Matching rule                                     |
| ---------------------- | ------------------------------------------------- |
| `name`, `venue`        | Case-insensitive literal substring after trimming |
| `category`             | Exact match after trimming and lowercasing        |
| `startDate`            | Inclusive lower bound on event start              |
| `endDate`              | Exclusive upper bound on event start              |
| `minPrice`, `maxPrice` | Inclusive bounds in paise                         |

Example: `GET /api/events/search?venue=River&category=concert&minPrice=0&maxPrice=40000`. Percent-encode `+` as `%2B` in offsets. [Workflow examples](reports/phase-3.md)

</details>

<details>
<summary><b>Booking, cancellation and history</b></summary>

<br />

`POST /api/events/:id/book` accepts `{ "tickets": 2 }` or `{ "tickets": 2, "seatIds": ["A4", "A5"] }` and returns `201`:

```json
{
  "booking": {
    "id": "6bfce30d-7ba1-4b39-9602-6579fd2d5807",
    "eventId": "46ac7354-282c-441a-9a68-a96252b17bb8",
    "tickets": 2,
    "unitPriceMinor": 35000,
    "totalPriceMinor": "70000",
    "currency": "INR",
    "bookedAt": "2030-08-01T12:00:00.000Z",
    "status": "CONFIRMED"
  },
  "event": {
    "name": "Blue Hour",
    "venue": "River Hall",
    "dateTime": "2030-08-23T14:00:00.000Z"
  }
}
```

| Error                                  | Meaning                                          |
| -------------------------------------- | ------------------------------------------------ |
| `404 EVENT_NOT_FOUND`                  | Event missing or logically deleted               |
| `409 EVENT_ALREADY_STARTED`            | Event is at or past its start                    |
| `409 INSUFFICIENT_SEATS`               | Quantity exceeds availability                    |
| `409 INVENTORY_LIMIT_EXCEEDED`         | Addition would exceed the capacity limit         |
| `404 BOOKING_NOT_FOUND`                | Unknown booking, or one owned by another account |
| `409 BOOKING_ALREADY_CANCELLED`        | Original cancellation is preserved               |
| `409 BOOKING_CANCELLATION_NOT_ALLOWED` | Event was logically deleted                      |

Each accepted request creates a distinct reservation, so avoid automatic resubmission after a lost response and reconcile via `GET /api/bookings/me`. History sorts by `bookedAt` descending, includes cancelled bookings and past events, and keeps the price recorded at booking time. [Transaction decision (ADR-004)](docs/decisions/ADR-004-transactional-booking.md)

</details>

## 🧪 Testing

This project was built test-first. Every phase records observed RED and GREEN cycles in its report.

| Command                           | Scope                                                              |
| --------------------------------- | ------------------------------------------------------------------ |
| `npm run format:check`            | Formatting                                                         |
| `npm run lint`                    | TypeScript and JavaScript lint                                     |
| `npm run typecheck`               | Strict TypeScript across workspaces                                |
| `npm test`                        | API unit, isolated HTTP and React component tests                  |
| `npm run test:coverage`           | API, PostgreSQL and React tests with V8 coverage                   |
| `npm run test:db`                 | Isolated PostgreSQL API and operator tests                         |
| `npm run build`                   | API output and Vite production bundle                              |
| `npm run test:e2e`                | Classic browser workflows (`--disable-webgl`) and axe scans        |
| `npm run test:e2e:webgl`          | Real-WebGL 3D venue, assigned-seat and showtime workflows          |
| `npm run --silent bookings:audit` | Read-only reconciliation of inventory, assigned seats and bookings |

```console
npm run build
npx playwright install chromium
npm run test:e2e
```

- Set `EVENITY_BROWSER=msedge` to use installed Microsoft Edge.
- Set `EVENITY_CAPTURE_SCREENSHOTS=1` to refresh evidence in `docs/screenshots/`.
- Run the compiled admin and two-customer smoke workflow with `node --env-file-if-exists=.env apps/api/tests/events.smoke.ts`.
- Coverage is written to `reports/coverage/` and JUnit files to `reports/test-results/`.

See [Database guide](docs/DATABASE.md#read-only-booking-integrity-audit) and [Development workflow](docs/GIT-WORKFLOW.md).

## 📚 Documentation

| Guide                                          | Description                          |
| ---------------------------------------------- | ------------------------------------ |
| [Engineering docs](docs/README.md)             | Entry point for all documentation    |
| [Customer guide](docs/USER-GUIDE.md)           | Booking and managing tickets         |
| [Administrator guide](docs/ADMIN-GUIDE.md)     | Publishing, venues and check-in      |
| [API reference](docs/API-REFERENCE.md)         | Endpoints and payloads               |
| [Database schema](docs/DATABASE-SCHEMA.md)     | Tables and constraints               |
| [CLI reference](docs/CLI-REFERENCE.md)         | Operator and catalogue commands      |
| [Deployment](docs/DEPLOYMENT.md)               | Hosting and environment setup        |
| [Known limitations](docs/KNOWN-LIMITATIONS.md) | Sandbox payments vs. live guarantees |

### Verification reports

[Event publication](reports/event-publication.md) · [Cinema visual gate](reports/cinema-visual-gate.md) · [Phase 2](reports/phase-2.md) · [Phase 3](reports/phase-3.md) · [Phase 4](reports/phase-4.md) · [Phase 5](reports/phase-5.md) · [Phase 6](reports/phase-6.md) · [Phase 7](reports/phase-7.md) · [Phase 8](reports/phase-8.md)

## 🤖 My AI usage

Original session history lives in [`prompts/`](prompts/README.md).

<details>
<summary><b>Phases 1–5: OpenAI Codex</b></summary>

<br />

OpenAI Codex read the assessment PDF, mapped routes and deliverables, drafted the architecture and TDD plan, and built the Phase 1 scaffold. **Phase 2** implemented and tested the authentication contracts. **Phase 3** wrote and ran the event RED tests, implemented the passing API and migrations, and verified duplicate inserts with two blocked PostgreSQL sessions. **Phase 4** recorded six RED and GREEN pairs and implemented row-locked booking and seat replenishment, verifying exact price snapshots, real PostgreSQL contention and fault-induced rollback. **Phase 5** added history and cancellation endpoints and verified the lifecycle with lock contention, fault injection and the compiled workflow.

[Phase 2](reports/phase-2.md) · [Phase 3](reports/phase-3.md) · [Phase 4](reports/phase-4.md) · [Phase 5](reports/phase-5.md)

</details>

<details>
<summary><b>Phase 6: OpenAI Codex</b></summary>

<br />

Codex reread the PDF, wrote and ran the frontend RED tests, integrated the React app with the API and created the static CSS design. It tested compiled browser journeys against isolated PostgreSQL, captured screenshots, checked keyboard and reduced-motion interactions and added the read-only booking integrity audit. [Phase 6](reports/phase-6.md)

</details>

<details>
<summary><b>Phases 7–8: Antigravity</b></summary>

<br />

**Phase 7** built the procedural Three.js / React Three Fiber venue engine across seven RED-GREEN stages: the 12-row cinema with `Cinematic`, `Performance` and `Classic` modes, a throttled 12 fps secondary `WebGLRenderTarget` live preview, the View Quality Engine and Smart Seat Finder, the lazy-loaded 3D landing and booking dashboard, five more venue architectures, PostgreSQL assigned-seating migrations with concurrency tests, 3D auth portals, the titanium ticket reveal, the post-booking showtime walkthrough and the administrator Venue Builder.

**Phase 8** stabilized the discovery baseline (`f17c5c4`), added automatic Prisma client generation to API builds, refined typography across the workspace, added inline 3D stages and pass showcases, two-seat viewpoint comparison, and delivered the commercial expansion across four RED-GREEN cycles (see [Commercial expansion](#-features)).

[Phase 7](reports/phase-7.md) · [Phase 8](reports/phase-8.md)

</details>

> **📝 Developer reflection to complete before submission.** Record any prior ChatGPT planning or other AI use that contributed, with the corresponding original sessions. Describe where each tool helped, what you reviewed or changed, and how it affected your workflow. Use examples from your own work and be ready to discuss them in the interview.

## 👤 Author and acknowledgements

**Krishna Baviskar** maintains Evenity for the Incubyte TDD Kata.

Thanks to [TMDB](https://www.themoviedb.org/) for catalogue metadata and Google Identity Services for optional sign-in. AI contributions are recorded in [My AI usage](#-my-ai-usage).

<div align="center">

<img src="docs/logo/Cream-Gold Ticket Emblem on Navy.png" alt="Evenity" width="56" />

**Evenity** · Go Beyond. Go Live.

</div>
