# Cinema reconstruction · first visual gate

Milestones A and B are ready for developer visual review on `visual/cinema-booking`. The overview below is a 1440 × 900 capture of the compiled React application in Microsoft Edge on 12 December 2026.

![The Evenity cinema showing After the Tide, three seating banks, a live seat camera and the reservation controls](../docs/screenshots/cinema-gate/01-overview.png)

## Implementation map

The first gate covers the authenticated cinema on `/book/:eventId` and its existing alias `/events/:eventId`. The five supplied Reelhaus frames guide the overview, preview, quality overlay and two dialogs. The Phase 7 cinema capture shows the starting point.

| Area                      | Change at this gate                                                                                                                            | Existing foundation                                                                               |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Customer booking          | A viewport-sized cinema with scoped navigation, theme, controls, review and receipt                                                            | Event discovery query, session, quantity validation, currency arithmetic and booking workflow     |
| Cinema rendering          | Curved projection with a two-shot photographic sequence, upholstered seat instances, interior lighting, stepped aisles and panel-aware cameras | Configured blocks, generated seat coordinates, deterministic sightline and recommendation engines |
| Inventory                 | Link selectable seats and class counts to the event's seat map                                                                                 | Existing seat-map API, booking endpoint, database locks and historical prices                     |
| Fallback and other routes | Retain Classic booking and the existing public, administrator and other venue presentations                                                    | Existing routes, role checks, ticket wallet and post-booking experience                           |
| Evidence                  | Capture the running application at 1440 × 900 using isolated PostgreSQL data                                                                   | Playwright, the test role and the real Express API                                                |

## Browser evidence

The assigned-seat journey opens `/book/:eventId`. The fixture creates a 216-seat screening, prices each ticket at ₹550 and reserves eight seats through the API for a second customer. The reviewer can follow the selected seat from its headrest to the receipt. The test reads the booking from PostgreSQL by the receipt reference, checks the historical seat and active assignment, verifies 207 seats remain and runs the inventory audit.

| State                      | Browser capture                                                                                                                                                                                                                |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Inspect and select a seat  | [Pointer hover](../docs/screenshots/cinema-gate/02-hover.png) · [Selected seat](../docs/screenshots/cinema-gate/03-selection.png)                                                                                              |
| Inspect the sightline      | [Quality scores](../docs/screenshots/cinema-gate/04-view-quality.png) · [Expanded secondary camera](../docs/screenshots/cinema-gate/05-live-preview.png) · [Seated perspective](../docs/screenshots/cinema-gate/06-seated.png) |
| Change the hall appearance | [Light theme with the same selection](../docs/screenshots/cinema-gate/07-light.png)                                                                                                                                            |
| Reserve in the hall        | [Review](../docs/screenshots/cinema-gate/08-review.png) · [Confirmation](../docs/screenshots/cinema-gate/09-confirmation.png)                                                                                                  |
| Use a portrait viewport    | [Phone hall](../docs/screenshots/cinema-gate/11-mobile-hall.png) · [Phone booking sheet](../docs/screenshots/cinema-gate/10-mobile.png) · [Tablet hall](../docs/screenshots/cinema-gate/12-tablet-hall.png)                    |

A separate journey opens `/events/:eventId` for a general-admission screening with ten tickets and three configured example viewpoints. It inspects gallery position `G-R2`, sends `{"tickets": 2}` and reads back a confirmed ₹700 booking with zero assigned seats and eight tickets available. [Both browser journeys](../tests/webgl-e2e/cinema-gate.spec.ts)

The auditorium, seats and lighting are procedural Three.js geometry. Two locally bundled CC0 photographs supply the projection. Manrope, Inter and JetBrains Mono are self-hosted through Fontsource, and the icon and font notices ship with the application. [Asset credits and source photographs](../apps/web/public/cinema/credits.txt) · [License notices](../apps/web/public/cinema/licenses/)

## Verification

| Command                                                                      | Result                                                       | Exit |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------ | ---- |
| `npm test`                                                                   | 120 unit and component tests                                 | 0    |
| `npm run test:db`                                                            | 254 isolated PostgreSQL tests                                | 0    |
| `npm run test:e2e`                                                           | 6 Classic browser journeys                                   | 0    |
| `npm run test:e2e:webgl`                                                     | 4 WebGL browser journeys including both cinema booking modes | 0    |
| `npm run build`, `npm run typecheck`, `npm run lint`, `npm run format:check` | Each command passed                                          | 0    |

The first unit run overlapped a production build and exited 1 with five timing or element-lookup failures. All 120 passed with three workers and again under the default command. Typechecking caught a database assertion using the API field name. The corrected assertion reads Prisma's `ticketQuantity`. The final suite runs recorded zero failures and zero skips.

The browser checks pointer selection, keyboard seat inspection, Escape and focus restoration, a populated live camera image and the same mounted canvas through confirmation. The receipt passed its automated axe WCAG A/AA checks. The browser resized to 1920 × 1080, 1440 × 900, 1366 × 768, 768 × 1024, 430 × 932 and 390 × 844. Phone and tablet evidence comes from desktop Edge viewport emulation. Physical touch devices remain unverified.

### Desktop rendering

Edge 158.0.4370.61 used Intel UHD Graphics via ANGLE/D3D11. The test measured 60 rendered frame intervals per mode after warm-up at 1440 × 900 with 216 seats and the compact preview visible.

| Mode        | Median frame interval | 95th percentile | Draw calls per rendered frame, median (range) |
| ----------- | --------------------: | --------------: | --------------------------------------------: |
| Cinematic   |                 32 ms |           48 ms |                                    34 (34–67) |
| Performance |                 17 ms |           31 ms |                                    28 (28–55) |

The production build reports a 919.79 kB minified React Three Fiber chunk (243.16 kB gzip). These measurements describe this desktop and scene. The earlier Phase 7 report contains the existing recordings. Full customer and administrator journey recordings belong to the later reconstruction milestones. [Phase 7 evidence](phase-7.md#visual-evidence)

### Reproduce the captures

Use the repository's Node and npm versions, installed dependencies, generated Prisma client and loopback `evenity_test` database and role. Playwright starts the compiled API and serves the built SPA against a fresh migrated test schema. Run from the repository root in PowerShell with Edge installed. [Setup](../README.md) · [Browser fixture](../tests/e2e/system.ts)

```powershell
npm.cmd run build
$env:EVENITY_BROWSER = 'msedge'
$env:EVENITY_CAPTURE_CINEMA = '1'
$env:EVENITY_MEASURE_CINEMA = '1'
npm.cmd run test:e2e:webgl -- cinema-gate.spec.ts
```

## History and handoff

| Behaviour                                                    | RED       | GREEN     |
| ------------------------------------------------------------ | --------- | --------- |
| In-hall review and committed receipt                         | `4e9e54c` | `78c10c4` |
| Twelve-row cinema, physical aisles and configured geometry   | `52d4cee` | `c1de9db` |
| Authoritative seat inventory in Classic checkout             | `fa924ec` | `f16afa3` |
| Portrait booking sheet and fully reachable preview controls  | `7d3accb` | `ab444b1` |
| Saved general-admission sightlines and quantity-only booking | `c9bc456` | `64d1543` |

The visual approval decision belongs to the developer. Milestone C starts with the authenticated Experience District after that decision. The remaining milestones cover the full reservation lifecycle, other indoor venues, Ticket Vault, the administrator workspace, device optimization and final evidence.

Seventeen native Codex JSONL exports are present in the ignored local transcript directory. Reviewed transcript publication, the active session's final export and the developer's assessment reflection remain outstanding. [History workflow](../prompts/README.md)
