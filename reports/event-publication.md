# From event publication to a reserved seat

## Command Centre event editor

The administrator workspace uses the same navigation bar as Events, Booking and My Bookings. **Create event** and **Edit event** open the auditorium with a separate form for event details and seating. On smaller portrait screens the form scrolls below the preview. [Command Centre](../docs/screenshots/event-editor/command-centre.jpg) · [Phone editor](../docs/screenshots/event-editor/mobile-editor.jpg)

On 12 December 2026, a read-only query supplied the saved 200-seat _Ramayan_ auditorium for an isolated PostgreSQL test. The administrator changed the centre section from ten to eleven seats in each of its ten rows. The preview showed **210 seats** and **+10 vs published**. Saving the layout and title together produced 210 numbered seats in PostgreSQL. A registered customer found the renamed event, booked the new seat **C-A11**, and opened its first-person ticket view. The database recorded C-A11 against the booking and 209 remaining seats. [Draft capacity](../docs/screenshots/event-editor/draft-capacity.jpg) · [Saved 2D plan](../docs/screenshots/event-editor/light-plan.jpg) · [View from C-A11](../docs/screenshots/event-editor/booked-new-seat.jpg)

Edge checked the preview, editor, taskbar and save controls at 320, 390, 541, 741, 880, 1024 and 1440 CSS pixels. Phone and tablet widths used viewport emulation. The light 2D editor passed the automated axe WCAG A/AA checks. The unit regression also builds a 576-seat hall and compares its seat numbers, widths and positions with checkout. PostgreSQL regression cases cover replenished seats, protected reservations and larger configured requests. [Auditorium tests](../apps/web/tests/admin-auditorium.test.ts) · [Database tests](../apps/api/tests/events-manage.db.test.ts)

| Final check                                                                  | Scope                                              | Exit |
| ---------------------------------------------------------------------------- | -------------------------------------------------- | ---- |
| `npm run build`, `npm run typecheck`, `npm run lint`, `npm run format:check` | Production and static checks                       | 0    |
| `npm test -- --maxWorkers=1`                                                 | 136 unit, HTTP and React tests                     | 0    |
| `npm run test:db`                                                            | 259 isolated PostgreSQL tests                      | 0    |
| `npm run test:e2e` and `npm run test:e2e:webgl` with Edge                    | 7 WebGL-disabled and 5 WebGL browser journeys      | 0    |
| Local Ramayan editor and customer browser check                              | Updated layout, responsive controls and seat C-A11 | 0    |

RED commits `e180a1c` and `38ccb79` record the initial missing editor, rejected combined update, overlapping banks, lost inventory seat and oversized configured request. A subsequent full React run exited 1 because both the inventory hint and save error matched the booking-protection message. The editor now gives a distinct instruction for increasing capacity when a booking already exists. The final full run passed all 136 tests.

## Running local customer dashboard

On 12 December 2026, the two existing _Ramayan_ screenings in `evenity_dev` had already started at 1:36 am and 1:38 am IST. The signed-in customer saw the empty programme. The dashboard now keeps the stage artwork and offers **Refresh events**. An empty search offers **Browse all events** to clear its filters. [Empty dashboard](../docs/screenshots/local-programme/empty.png) · [Recovery tests](../apps/web/tests/discovery.test.tsx)

An administrator used the event editor on the running local app to publish **Ramayan (local preview)** in Pune. For this preview, we chose 9 January 2027 at 7:30 pm IST and configured 200 numbered seats at the existing ₹20 ticket price. Publication returned HTTP 201 for event `f9f1e1cd-1d61-4315-acc9-8490160b9fed` (`RAMAYAN-PREVIEW-0109`). The Command Centre selected that ID. A customer in a separate Edge session refreshed Events, saw the screening and followed its booking link. [Customer dashboard](../docs/screenshots/local-programme/dashboard.png) · [Seat selection](../docs/screenshots/local-programme/seats.png)

The customer reserved **C-E5**. PostgreSQL recorded booking `69654a30-abf5-41b8-b842-a3b6a9dc4786` at 2,000 paise. The Command Centre showed 199 available, one reserved and 0.5% occupancy. Cancelling from My Bookings released C-E5 and restored 200 available and 0% occupancy. At 390 px with reduced motion, the customer reopened the released seat and reached review at ₹20.00. The preview remains in the development database for the next customer. [Command Centre during the reservation](../docs/screenshots/local-programme/command-centre.png) · [Mobile dashboard](../docs/screenshots/local-programme/mobile-dashboard.png) · [Mobile seat selection](../docs/screenshots/local-programme/mobile-seats.png)

At 4:22 am IST, a later reservation had brought availability to 199. The event counter and the count of available numbered seats agreed. The verification booking was cancelled and its seat was available.

The first local browser run reached review and exited 1 on a text assertion expecting `₹20`. The corrected check matched the displayed `₹20.00`, reopened the same published UUID and completed the journey with exit 0. The two discovery regression cases first failed as expected (exit 1). All nine discovery and search cases then passed (exit 0). The combined suite passed 382 checks, including 256 against isolated PostgreSQL. The seven WebGL-disabled and five WebGL browser journeys, production build, typecheck, lint and format check each exited 0.

## Reopening a booked cinema seat

A read-only check of the development database found a confirmed reservation for **C-J7** at **Ramayan (local preview)**. Its published 200-seat layout gives that seat **86/100** overall, with distance **81**, alignment **92**, eye level **75** and sightline **100**.

Edge opened **My Bookings → Experience in 3D** against the running local frontend. The browser used an isolated PostgreSQL test reservation for C-J7 with the same published layout. The seat camera faced the cinema screen, the arrow keys changed the view, and **Back to hall** marked C-J7 in the auditorium. At 390 px wide, the quality sheet expanded to show the four factors. Losing the WebGL context switched to the 2D seating plan with the same seat and score. [Seated view](../docs/screenshots/local-programme/booked-seat.jpg) · [Wallet tests](../apps/web/tests/wallet-seat-view.test.tsx) · [Publication journey](../tests/e2e/publication-flow.ts)

## Shared customer navigation

The confirmation ticket and My Bookings now open the same booked auditorium. In Edge, the running frontend displayed an isolated ₹20 reservation for C-G5 on a copy of the published Ramayan layout. The pass followed dark and light appearance. Enter on the ticket opened the saved seat, and losing WebGL preserved it on the 2D plan. The taskbar stayed above scrolling content on the customer pages at widths from 320 to 1518 px. The final runs passed 133 unit, HTTP and React tests with one worker, seven browser journeys without WebGL and five with WebGL. [Ticket regression](../tests/webgl-e2e/phase7-webgl.spec.ts) · [Scrolling regression](../tests/e2e/evenity.spec.ts)

Events, Booking and My Bookings share one navigation bar. Its active highlight slides to the destination as the page opens. Booking returns to the most recently opened event during tab navigation. Before the customer opens an event, it shows the published catalogue at `/book`. Search takes keyboard focus to the event-name field. Opening a confirmed ticket’s auditorium keeps My Bookings active. [Navigation regression](../apps/web/tests/customer-navigation.test.tsx)

Edge verified the bar at the same desktop position across Events and My Bookings. At 390 × 844, both headings appeared below the two-row header. The auditorium kept its full-height canvas and its seat controls below the tabs at widths of 320, 390 and 768 px. The screenshots use administrator-created events and a confirmed B3 reservation in isolated PostgreSQL. [Desktop Events](../docs/screenshots/navigation-events.jpg) · [Mobile My Bookings](../docs/screenshots/navigation-my-bookings.jpg)

The React regression first exited 1 because Events lacked the Booking link. The mobile regression then caught a title 19.19 px from the top of the viewport, inside the 108 px header. Both targeted checks passed after the focus and scrolling fix. The seven WebGL-disabled and five WebGL browser journeys also exited 0, including publication, discovery, booking and cancellation. [Mobile browser regression](../tests/e2e/evenity.spec.ts) · [Publication journey](../tests/e2e/publication-flow.ts)

The first three-worker unit run exited 1 when two lazy-loaded views missed their test timeouts. Both passed on the targeted rerun. The final single-worker run passed all 133 unit, HTTP and React tests. The production build, typecheck, lint and formatting check each exited 0.

## Isolated publication test

On 12 December 2026, an administrator published **An Evening in Amber** for 18 December at 7:30 pm IST in Lantern Theatre, Mumbai. A customer in a separate Edge session found the same event, booked seat **C-A1** for **₹798.25**, signed in again and reopened the seat from My Bookings. The customer then cancelled the booking. Both accounts saw all 14 seats available again. [Administrator recording](../docs/screenshots/publication/administrator.webm) · [Customer recording](../docs/screenshots/publication/customer.webm)

| Action            | Result for event `AMBER-413FC9CD`                                                                                                                                                                                            | Browser evidence                                                                                                                 |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Publish           | The editor received HTTP 201. PostgreSQL contained the event and 14 assigned seats. The Command Centre selected the returned event ID.                                                                                       | [Published event](../docs/screenshots/publication/published.png)                                                                 |
| Discover          | The already-open customer session refreshed Events. A name search found the performance, and its booking link contained the published UUID.                                                                                  | [Customer Events](../docs/screenshots/publication/discovery.png)                                                                 |
| Reserve           | The customer selected C-A1 and reviewed ₹798.25. PostgreSQL linked the seat to the confirmed booking and recorded 79,825 paise.                                                                                              | [Seat selection](../docs/screenshots/publication/booking.png) · [Confirmation](../docs/screenshots/publication/confirmation.png) |
| Check inventory   | The selected event showed 13 available out of 14. Across all four upcoming events, one seat was reserved out of 50, giving 2% occupancy.                                                                                     | [Command Centre after reservation](../docs/screenshots/publication/command-centre.png)                                           |
| Reopen and cancel | The reauthenticated wallet showed the same booking reference and opened C-A1 in the saved theatre. Cancellation released C-A1, retained the cancelled booking and restored 14 available. Aggregate occupancy returned to 0%. | [My Bookings](../docs/screenshots/publication/wallet.png) · [Restored inventory](../docs/screenshots/publication/restored.png)   |

The event UUID was `9cbaac03-9e0d-4a0d-81ca-7e5a2a40442d`. The booking UUID was `343d609e-1ea7-4f2e-b238-b04aec00c20f`. The browser test read both records directly within its migrated PostgreSQL schema. The fixture fixes the application clock at 11 December 2026, 3:30 pm IST, and drops its own schema on teardown. [Database values from the recording](../docs/screenshots/publication/verification.json) · [Browser assertions](../tests/e2e/publication-flow.ts)

## What caused the discrepancy

- The previous editor sent event creation and venue configuration as separate requests. Its venue draft could lag behind the visible controls. The creation regression captured a six-seat draft submitting capacity 48 without its layout. Publication now writes event details, the validated layout and assigned seats together. [Editor regression](../apps/web/tests/admin-edit.test.tsx) · [PostgreSQL regression](../apps/api/tests/events-create.db.test.ts)
- Management previously used the customer’s upcoming-only query. A read-only check of the local development database found two historical events and zero upcoming events. The Command Centre now reads the administrator-only managed catalogue and can select historical events. Customer discovery continues to list future performances. After publication, the editor selects the returned UUID. **Refresh events** and **Refresh inventory** fetch changes made by another account. [Catalogue and access tests](../apps/api/tests/events-list.db.test.ts) · [Command Centre](../apps/web/src/admin/AdminEventsPage.tsx)
- Before the changes, the active discovery route rendered the event grid and the administrator route rendered the inventory table. On `visual/cinema-booking`, those routes mount the featured-event carousel and Command Centre. The local Vite server served both modules and the new workspace stylesheet. The Vite and API health checks responded on their configured loopback ports. [Local Events](http://127.0.0.1:5173/events) · [Local Command Centre](http://127.0.0.1:5173/admin) · [API health](http://127.0.0.1:3000/api/health)
- The wallet’s seat view used a category template and generated occupancy when opening a ticket again. It now reads the event’s authenticated seat map, shares the layout resolution used at checkout, and closes when the reservation is cancelled. [Wallet regression](../apps/web/tests/wallet-seat-view.test.tsx)

The booking screen displays the persisted performance time and event price. Seat classes describe the layout. Checkout ends at reservation confirmation. The customer screens omit the reference’s payment step and notification bell. The discovery artwork and the Command Centre operator illustration come from the supplied designs. The theatre seating and seat camera use WebGL. [Artwork credits](../apps/web/public/programme/credits.txt)

## Verification and reproduction

The recordings used application commit `e01b5fb`, Node 26.5.0, PostgreSQL 18.7 and Microsoft Edge 158.0.4370.61. Playwright served the production SPA and compiled Express API together on a temporary loopback port. The two recordings decode at 1280 × 800. [Browser fixture](../tests/e2e/system.ts)

| Check                                                                        | Scope                                                                                  | Exit |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ---- |
| `npm run test:coverage -- --maxWorkers=3`                                    | 380 passed, including 256 isolated PostgreSQL tests and 124 unit, HTTP and React tests | 0    |
| `npm run test:e2e`                                                           | 7 WebGL-disabled browser journeys                                                      | 0    |
| `npm run test:e2e:webgl`                                                     | 5 WebGL browser journeys, including the two recorded sessions                          | 0    |
| `node --env-file-if-exists=.env apps/api/tests/events.smoke.ts`              | All 11 assessment routes against the compiled API and PostgreSQL                       | 0    |
| `npm run build`, `npm run typecheck`, `npm run lint`, `npm run format:check` | Production build and static checks                                                     | 0    |

To repeat the publication journey on Windows, use an installed Edge browser, generated Prisma client and the configured `evenity_test` database and role. The capture flag writes new recordings, screenshots and database values for that run. [Project setup](../README.md#database-setup)

```powershell
npm.cmd run build
$env:EVENITY_BROWSER = 'msedge'
npm.cmd run test:e2e -- publication.spec.ts
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $PWD 'reports/test-results/playwright-browsers'
node ./node_modules/playwright/cli.js install ffmpeg
$env:EVENITY_CAPTURE_PUBLICATION = '1'
npm.cmd run test:e2e:webgl -- publication.spec.ts
```

The production build reports a size warning for the lazy-loaded React Three Fiber chunk (919.79 kB minified, 243.16 kB gzip). This session’s native transcript is due for export and review after the session closes. [Transcript workflow](../prompts/README.md)
