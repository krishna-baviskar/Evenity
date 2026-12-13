# Testing and evidence

Vitest covers pure rules, HTTP boundaries, React components and PostgreSQL integration. The database fixture creates an isolated schema and checks the loopback host, database name and role. Playwright runs customer and administrator journeys against an isolated API. The main browser configuration disables WebGL. A separate command exercises the graphics path.

The CI workflow installs locked dependencies, generates Prisma Client, checks formatting, lint and types, runs coverage, builds the workspaces and executes Chromium journeys. The WebGL suite is a separate local check. The following inventory links each suite to its executable assertions.

- [admin-provision.db.test.ts](../apps/api/tests/admin-provision.db.test.ts) — the operator command provisions a normalized administrator with an Argon2id hash.
- [assigned-seating.db.test.ts](../apps/api/tests/assigned-seating.db.test.ts) — atomically reserves multiple assigned seats, exposes seat map availability and passes integrity audit.
- [auth-access.test.ts](../apps/api/tests/auth-access.test.ts) — a protected operation requires a bearer token and accepts a valid one.
- [auth-google.db.test.ts](../apps/api/tests/auth-google.db.test.ts) — returns 503 when Google Sign-In is not configured while preserving email/password auth.
- [auth-google.test.ts](../apps/api/tests/auth-google.test.ts) — readGoogleAuthConfig returns null when unconfigured and trims configured client IDs.
- [auth-login.db.test.ts](../apps/api/tests/auth-login.db.test.ts) — returns a signed token and the public profile for a registered customer.
- [auth-registration.db.test.ts](../apps/api/tests/auth-registration.db.test.ts) — registers a customer with valid account details.
- [booking-cancellation-concurrency.db.test.ts](../apps/api/tests/booking-cancellation-concurrency.db.test.ts) — restores five seats once when three cancellations queue for one booking.
- [booking-cancellation.db.test.ts](../apps/api/tests/booking-cancellation.db.test.ts) — returns the same sanitized 404 for non-owned and unknown bookings.
- [booking-history.db.test.ts](../apps/api/tests/booking-history.db.test.ts) — returns an empty booking history for an authenticated account without bookings.
- [booking-input.test.ts](../apps/api/tests/booking-input.test.ts) — accepts only the assessment field for each operation.
- [booking-integrity.db.test.ts](../apps/api/tests/booking-integrity.db.test.ts) — audits exact maximum pricing and logically deleted history, then reports drift without repairs.
- [booking-storage.db.test.ts](../apps/api/tests/booking-storage.db.test.ts) — restricts deleting an event row or user row referenced by a booking.
- [bookings-concurrency.db.test.ts](../apps/api/tests/bookings-concurrency.db.test.ts) — serializes concurrent booking and seat replenishment without losing inventory.
- [bookings.db.test.ts](../apps/api/tests/bookings.db.test.ts) — rejects a booking when the event starts while the request waits for the lock.
- [catalogue-cli.test.ts](../apps/api/tests/catalogue-cli.test.ts) — extracts sanitized host, database, and schema without exposing credentials.
- [catalogue-demo-events.test.ts](../apps/api/tests/catalogue-demo-events.test.ts) — generates 160 original live events matching category quotas and balanced across all 10 cities.
- [catalogue-import.db.test.ts](../apps/api/tests/catalogue-import.db.test.ts) — dry-run performs zero DB writes, apply imports idempotently while preserving bookings, and sync preserves admin edits.
- [catalogue-venues-showtimes.test.ts](../apps/api/tests/catalogue-venues-showtimes.test.ts) — generates 30 unique demonstration venues across all 10 supported cities with valid hall layouts.
- [commercial-checkout-payments.db.test.ts](../apps/api/tests/commercial-checkout-payments.db.test.ts) — computes authoritative totals with food and coupons, deduplicates idempotency keys, verifies HMAC payment signatures and reconciles refunds.
- [commercial-holds-showtimes.db.test.ts](../apps/api/tests/commercial-holds-showtimes.db.test.ts) — creates reusable venues, isolates multi-showtime seat inventory and rejects overlapping hall schedules.
- [commercial-tickets-admin.db.test.ts](../apps/api/tests/commercial-tickets-admin.db.test.ts) — enforces atomic single-entry QR check-in, verified booking reviews, notifications, formula-safe CSV export and audit logs.
- [event-input.test.ts](../apps/api/tests/event-input.test.ts) — normalizes a timezone offset to its UTC instant and accepts the int4 upper bound.
- [events-create.db.test.ts](../apps/api/tests/events-create.db.test.ts) — publishes the event and its assigned seats together, allowing correction of a rejected layout under the same code.
- [events-list.db.test.ts](../apps/api/tests/events-list.db.test.ts) — lists an empty collection for an authenticated administrator.
- [events-manage.db.test.ts](../apps/api/tests/events-manage.db.test.ts) — edits assigned sections while retaining seats added through inventory and their booking references.
- [events-search.db.test.ts](../apps/api/tests/events-search.db.test.ts) — publishes programme metadata and discovers it by city, language, genre and performer.
- [health.test.ts](../apps/api/tests/health.test.ts) — the API health endpoint responds with JSON.
- [http-security.test.ts](../apps/api/tests/http-security.test.ts) — CORS permits the configured browser origin and withholds access for other origins.
- [inventory.db.test.ts](../apps/api/tests/inventory.db.test.ts) — adds a seat to a sold-out event while preserving the confirmed booking.
- [login.test.ts](../apps/api/tests/login.test.ts) — validates and normalizes login independently of HTTP.
- [postgres.db.test.ts](../apps/api/tests/postgres.db.test.ts) — the test role connects to the test database in a read-only transaction.
- [provision-admin.test.ts](../apps/api/tests/provision-admin.test.ts) — provisioning validates the operator input before calling persistence.
- [public-discovery-boundary.test.ts](../apps/api/tests/public-discovery-boundary.test.ts) — supports q and limit parameters on GET /api/public/events/search for unauthenticated visitors.
- [public-events.test.ts](../apps/api/tests/public-events.test.ts) — keeps GET /api/events protected (401) while serving published upcoming events on GET /api/public/events.
- [registration-schema.test.ts](../apps/api/tests/registration-schema.test.ts) — normalizes public fields while preserving every password character.
- [tmdb-client.test.ts](../apps/api/tests/tmdb-client.test.ts) — prefers TMDB_API_TOKEN in Bearer mode and throws sanitized error when missing.
- [tmdb-normalizer.test.ts](../apps/api/tests/tmdb-normalizer.test.ts) — maps all eight configured Indian and international original languages cleanly.
- [tokens.test.ts](../apps/api/tests/tokens.test.ts) — rejects malformed tokens, wrong keys, unsupported algorithms and payload tampering.
- [admin-auditorium.test.ts](../apps/web/tests/admin-auditorium.test.ts) — enlarging cinema rows and seats leaves room for the aisles and reproduces the draft at checkout.
- [admin-edit.test.tsx](../apps/web/tests/admin-edit.test.tsx) — creates a real event with exact price and handles a duplicate code.
- [admin-inventory.test.tsx](../apps/web/tests/admin-inventory.test.tsx) — selects persisted events and calculates occupancy across upcoming capacity, excluding past performances.
- [auth-shell.test.tsx](../apps/web/tests/auth-shell.test.tsx) — keeps the mechanical panel mounted when switching to registration.
- [booking.test.tsx](../apps/web/tests/booking.test.tsx) — validates quantity, submits once while pending, and reveals the committed price.
- [camera-preview.test.tsx](../apps/web/tests/camera-preview.test.tsx) — calculates overview, section and non-clipping first-person seat camera poses with head-look support.
- [cinema-layout.test.ts](../apps/web/tests/cinema-layout.test.ts) — stages a twelve-row demonstration and fits actual unpositioned blocks around physical aisles without changing their seat IDs.
- [cinema-reservation.test.tsx](../apps/web/tests/cinema-reservation.test.tsx) — keeps the cinema mounted through assigned-seat review and the server-confirmed receipt.
- [classic-seat-inventory.test.tsx](../apps/web/tests/classic-seat-inventory.test.tsx) — Classic assigned seating waits for real inventory and recovers after a failed seat-map request.
- [commercial-ui-3d.test.tsx](../apps/web/tests/commercial-ui-3d.test.tsx) — exposes interactive 3D stages across discovery, wallet and Command Centre plus rendering mode controls.
- [customer-navigation.test.tsx](../apps/web/tests/customer-navigation.test.tsx) — keeps the two customer destinations across discovery, checkout and the wallet.
- [discovery-collections.test.tsx](../apps/web/tests/discovery-collections.test.tsx) — shows the latest published event first in the Recently Added collection.
- [discovery-venue-loading.test.tsx](../apps/web/tests/discovery-venue-loading.test.tsx) — EventsPage renders matched structural skeletons on initial load and keeps cards visible on background refresh.
- [discovery.test.tsx](../apps/web/tests/discovery.test.tsx) — the featured carousel links each administrator-created event to its own booking route.
- [google-auth.test.tsx](../apps/web/tests/google-auth.test.tsx) — omits Google Sign-In cleanly when VITE_GOOGLE_CLIENT_ID is absent.
- [landing-experience.test.tsx](../apps/web/tests/landing-experience.test.tsx) — supports light/dark theme switching, pill taskbar section links, FAQ accordion and clean account menu dismissal.
- [landing-header.test.tsx](../apps/web/tests/landing-header.test.tsx) — landing guests can sign in or register directly from the header.
- [landing-preview-curation.test.tsx](../apps/web/tests/landing-preview-curation.test.tsx) — selectFeaturedPreviewEvents deduplicates series screenings, balances categories, prioritizes availability, and caps at 6.
- [landing-scroll-engine.test.ts](../apps/web/tests/landing-scroll-engine.test.ts) — generates hyphenated 4-digit WebP filenames and respects Vite base paths.
- [landing.test.tsx](../apps/web/tests/landing.test.tsx) — lets visitors understand the booking journey and enter a chosen category after sign-in.
- [legal-pages.test.tsx](../apps/web/tests/legal-pages.test.tsx) — renders public Privacy Policy directly while logged out with metadata, TOC, Google User Data section, and theme toggle.
- [loading-architecture.test.tsx](../apps/web/tests/loading-architecture.test.tsx) — index.html sets persisted theme synchronously and renders Evenity branded boot fallback without raw landing copy.
- [money.test.ts](../apps/web/tests/money.test.ts) — formats the maximum persisted product and zero as exact paise.
- [public-events-access.test.tsx](../apps/web/tests/public-events-access.test.tsx) — unauthenticated guest accesses /events directly using public API without any private 401 calls and keeps shared taskbar with Sign in / Sign up controls.
- [register-errors.test.tsx](../apps/web/tests/register-errors.test.tsx) — keeps a duplicate-email registrant on the form and focuses the email field.
- [registration.test.tsx](../apps/web/tests/registration.test.tsx) — registers a customer through the SPA and directs them to sign in.
- [route-auth-loading.test.tsx](../apps/web/tests/route-auth-loading.test.tsx) — RouteLoadingFallback selects route-appropriate skeleton or stage loader without generic spinners.
- [route-errors.test.tsx](../apps/web/tests/route-errors.test.tsx) — keeps navigation available and offers safe recovery when a route fails to render.
- [search.test.tsx](../apps/web/tests/search.test.tsx) — combines filters using exact paise and inclusive/exclusive local date boundaries.
- [session.test.tsx](../apps/web/tests/session.test.tsx) — remembers an internal discovery destination and blocks customer admin navigation.
- [spatial-booking-dashboard.test.tsx](../apps/web/tests/spatial-booking-dashboard.test.tsx) — opens the immersive landing automatically without a rendering selector.
- [stage-g-experiences.test.tsx](../apps/web/tests/stage-g-experiences.test.tsx) — opens the same booked-seat auditorium from the confirmed 3D ticket and My Bookings.
- [transaction-wallet-admin-loading.test.tsx](../apps/web/tests/transaction-wallet-admin-loading.test.tsx) — WalletPage renders notched TicketWalletSkeleton during initial fetch and suppresses QR until pass data resolves.
- [venue-engine.test.tsx](../apps/web/tests/venue-engine.test.tsx) — validates venue configs and generates a deterministic 12-row cinema with stepped risers and wider recliners.
- [venue-templates.test.ts](../apps/web/tests/venue-templates.test.ts) — validates all six procedural venue templates with unique stable seat and zone identifiers.
- [view-quality-finder.test.tsx](../apps/web/tests/view-quality-finder.test.tsx) — scores centred prime cinema seats higher than extreme front corners, penalizes balcony overhang and adapts to sports fields.
- [wallet-seat-view.test.tsx](../apps/web/tests/wallet-seat-view.test.tsx) — enters the full auditorium at the ticketed seat and keeps its quality pinned while exploring.
- [wallet.test.tsx](../apps/web/tests/wallet.test.tsx) — lists historical and cancelled tickets, then refreshes after an eligible cancellation.
- [auth-journey.spec.ts](../tests/e2e/auth-journey.spec.ts) — records customer and administrator authentication through the mechanical shell.
- [auth-viewport.spec.ts](../tests/e2e/auth-viewport.spec.ts) — login and signup fit the viewport with their controls visible.
- [discovery-evidence.spec.ts](../tests/e2e/discovery-evidence.spec.ts) — captures customer discovery and verifies independent rails and booking destinations.
- [evenity.spec.ts](../tests/e2e/evenity.spec.ts) — customer registers, searches, books, cancels and verifies the restored seats.
- [navbar-discovery.spec.ts](../tests/e2e/navbar-discovery.spec.ts) — search and filters open from the customer navbar.
- [public-events-access.spec.ts](../tests/e2e/public-events-access.spec.ts) — supports guest landing curation, public /events discovery, booking login continuation, and backend security boundaries.
- [publication.spec.ts](../tests/e2e/publication.spec.ts)
- [cinema-gate.spec.ts](../tests/webgl-e2e/cinema-gate.spec.ts) — reviews the twelve-row cinema in a single viewport and reserves the inspected seats through PostgreSQL.
- [commercial-journey.spec.ts](../tests/webgl-e2e/commercial-journey.spec.ts) — completes commercial admin-to-customer 3D journey with holds, food, promo, sandbox payment, QR check-in, analytics and refund reconciliation.
- [landing-cinematic.spec.ts](../tests/webgl-e2e/landing-cinematic.spec.ts) — verifies 240-frame scroll choreography, stationary freeze, reverse scroll, 3D demo, themes, mobile viewports and captures evidence.
- [phase7-webgl.spec.ts](../tests/webgl-e2e/phase7-webgl.spec.ts) — loads the cinematic 4K hero landing page and adapts cleanly on mobile.
- [publication.spec.ts](../tests/webgl-e2e/publication.spec.ts)

## Implementation

- [ci.yml](../.github/workflows/ci.yml)
- [vitest.config.ts](../vitest.config.ts)
- [vitest.db.config.ts](../vitest.db.config.ts)
- [playwright.config.ts](../playwright.config.ts)
- [playwright.webgl.config.ts](../playwright.webgl.config.ts)
- [test-postgres.ts](../apps/api/tests/test-postgres.ts)

[Documentation index](README.md)
