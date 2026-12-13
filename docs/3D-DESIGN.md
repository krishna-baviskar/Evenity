# Universal Interactive 3D Venue Design

Evenity renders interactive venues with **Three.js**, **React Three Fiber**, **Drei**, and **React Three Postprocessing**. The browser’s reduced-motion preference automatically selects a lighter 3D presentation. When WebGL is unavailable or its context is lost, customers can book through the accessible 2D layout.

## Authenticated cinema

The first reconstruction gate introduces a dedicated cinema renderer on both booking URLs. The twelve-row walkthrough uses three banks with 4, 10 and 4 positions per row. Bookable events use their own inventory and price. Seats share shaped upholstery, curved shells, armrests and illuminated headrest geometry through instancing. The hall includes acoustic ribs, ceiling coffers, tread lights and row lettering. The screen projects two bundled CC0 photographs as an animated sequence. [Cinema implementation](../apps/web/src/spatial/cinema/CinemaCanvas.tsx) · [Asset credits](../apps/web/public/cinema/credits.txt)

The overview camera measures the floating panels or portrait bottom sheet and saves the orbit position on entering a seat. The seated camera permits drag and keyboard head-look around a fixed eye point. A second camera renders that seat into a 256 × 144 target, or 576 × 324 when expanded. The preview pauses while hidden. The interface offers dark, light and system appearance. Showtime lighting is a separate hall setting. [Browser evidence](../reports/cinema-visual-gate.md)

## Phase 7 visual identity

The entire spatial application uses a unified dark architectural palette:

| Material or role         | Token / Hex | Usage                                                                  |
| ------------------------ | ----------- | ---------------------------------------------------------------------- |
| Obsidian shell           | `#090910`   | Exterior walls, acoustic ceiling ribs, dimmed showtime framing         |
| Graphite seat shells     | `#1C1B29`   | Instanced seating bases, contoured backrests, stepped risers           |
| Brushed titanium         | `#8E96A8`   | Portal door frames, screen bezels, balcony balustrades, 3D ticket slab |
| Platinum typography      | `#F5F5F7`   | High-contrast headings, HUD labels, pitch markings, engraved pass text |
| Electric violet          | `#7C3AED`   | Architectural wall light bars, illuminated aisle strips, stage bounce  |
| Lilac (Classic tier)     | `#C6A6FF`   | Classic seating headrests and tier indicators                          |
| Cyan (Prime tier)        | `#22D3EE`   | Prime seating headrests, midfield stands, command-centre portal seams  |
| Amber (VIP / Recliner)   | `#F59E0B`   | Wider recliner shells, royal theatre boxes, VIP viewing decks          |
| Pink (Selected position) | `#EC4899`   | Active seat selection accent and vertical selection beam               |
| Emerald (Confirmed)      | `#22C55E`   | Committed 3D ticket crest and post-booking reserved seat highlight     |

## Universal procedural venue engine

All six supported event worlds share a single Zod-validated `VenueConfig` contract and deterministic `generateVenueLayout` engine in [`apps/web/src/spatial/venue-engine.ts`](../apps/web/src/spatial/venue-engine.ts):

1. **Cinema (`CINEMA_VENUE_CONFIG`)**: Curved concave LED screen rendering an original 16-second procedural `CanvasTexture` loop (approaching mountain storm, lightning flashes revealing distant ridges, golden-violet sunset transition, and Evenity feature title card), 12 stepped rows (`A`–`L`) across Left, Centre, and Right blocks, two illuminated aisles, Classic/Prime/Recliner widths, vertical wall light bars, and controlled bloom.
2. **Concert Arena (`CONCERT_VENUE_CONFIG`)**: Monumental stage with catwalk thrust, panoramic LED backdrop, smooth moving volumetric spotlight cones (user-toggleable, no rapid strobes), Main Floor and Stage-Side General Admission standing zones with procedural crowd ambience, Lower Arena Bowl, VIP Platforms, elevated Arena Sky Balcony, and drifting atmospheric particles.
3. **Theatre (`THEATRE_VENUE_CONFIG`)**: Grand golden proscenium arch, animated parting velvet curtains, abstract stage scenery and moving performer silhouettes, warm footlights, Orchestra Left/Centre/Right, Dress Circle Mezzanine, Upper Grand Balcony, and angled Royal Viewing Boxes with realistic overhang sightline differences.
4. **Sports Stadium (`SPORTS_VENUE_CONFIG`)**: Central emerald turf pitch with crisp boundary/centre markings, surrounding running track, four-sided tiered grandstands plus Platinum Skyboxes, four corner floodlight towers, suspended scoreboard, and live tactical ball motion.
5. **Conference Auditorium (`CONFERENCE_VENUE_CONFIG`)**: Keynote stage with brushed-titanium lectern, panoramic presentation display rendering live telemetry slides, Executive/Fellows front rows, West/Centre/East delegate wings, and three illuminated aisles.
6. **Open-Air Festival (`FESTIVAL_VENUE_CONFIG`)**: Multi-stage open-air dusk grounds (Apex Main Stage, Solaris Electronic Dome, Pulse Acoustic Pavilion), illuminated lantern walkways, General Admission lawns, and an Elevated VIP Viewing Deck — with zero fabricated numbered seats.

Repeated seating geometry (`shells`, `backrests`, `illuminated headrests`, and `risers`) renders via `THREE.InstancedMesh` so hundreds of seats draw in constant batched draw calls. Three.js WebGL modules (`VenueWebglCanvas`, `AuthPortalWebglCanvas`, `TicketRevealWebglCanvas`) load lazily via `React.lazy` only when WebGL is active.

## Camera engine and live secondary preview

- **Camera modes** ([`camera-math.ts`](../apps/web/src/spatial/camera-math.ts)): `overview` (bounded orbit, pan, zoom, touch), `section` (focused block elevation), `arrival` (illuminated entrance aisle walk-in), and `seat` (first-person eye positioned `+0.86 m` above seat base and `+0.22 m` forward of the backrest to prevent geometry clipping, with 360-degree seated head-look yaw).
- **First-person cleanliness**: Selection beams and exaggerated headrest scale automatically hide when `cameraMode === 'seat'`.
- **Reduced motion**: When `prefers-reduced-motion: reduce` is active, camera transitions resolve instantaneously (`0 ms`) and continuous decorative motion pauses.
- **Secondary live preview** ([`SeatPreviewRenderer.tsx`](../apps/web/src/spatial/components/SeatPreviewRenderer.tsx)): A secondary `THREE.PerspectiveCamera` renders the live 3D scene from the hovered, focused, or selected seat/zone into a `256×144` `THREE.WebGLRenderTarget` capped at `12 fps`, pausing completely when hidden or when no position is inspected.

## View Quality Engine, heatmap and Smart Seat Finder

[`view-quality.ts`](../apps/web/src/spatial/view-quality.ts) computes a deterministic `0–100` heuristic score (`poor`, `moderate`, `good`, `excellent`) from four normalized factors:

- **Cinema profile**: Viewing distance (`30%`), horizontal alignment & centredness (`30%`), vertical viewing angle (`25%`), and 3D sightline/obstruction clearance (`15%`).
- **Theatre & Concert profiles**: Incorporate 3D ray-slab intersection against overhanging balcony soffits and balustrades.
- **Conference profile**: Weights presentation readability distance and lateral viewing distortion.
- **Sports Stadium profile**: Evaluates pitch-relative midfield alignment, full-field downward elevation angle, and corner foreshortening rather than flat screen distance.

> [!NOTE]
> Heuristic sightline scores are geometric estimates for comparing positions inside virtual templates and are explicitly labelled as non-certified measurements.

The **Heatmap toggle** switches between `Seating class`, `View quality`, and `Availability` modes using both distinct colours and non-colour symbols, tier numbers, and score ranges. The **Smart Seat Finder** ([`smart-seat-finder.ts`](../apps/web/src/spatial/smart-seat-finder.ts)) recommends deterministic contiguous available seats within the same seating block and row (`best-overall`, `most-centred`, `closest`, `balanced`, `budget`, `premium-comfort`, `group`), refusing to split groups across an aisle unless the customer explicitly enables split seating.

## Complete post-booking 3D experience, auth portals and venue builder

- After confirmation, **View ticket** opens a rotatable pass in the active light or dark palette. It shows the booking reference, booked total and seats returned by the server. **Experience from your booked seat** opens the same `/bookings/:bookingId/experience` route as **Experience in 3D** in My Bookings. General admission offers **Explore the venue**. [Ticket viewer](../apps/web/src/spatial/PostBookingExperience3D.tsx) · [Checkout browser test](../tests/webgl-e2e/phase7-webgl.spec.ts)
- The auditorium loads an upcoming confirmed ticket from the signed-in customer's wallet. The cinema camera starts at the first booked seat facing the screen. Customers can look around, explore the hall and switch between seats on the same ticket. The panel calculates distance, alignment, eye level and sightline from the saved layout for the active booked seat. A 2D seating plan shows the same seat and score when WebGL is unavailable. General admission opens the venue overview. [Booked auditorium](../apps/web/src/spatial/cinema/BookedAuditorium.tsx) · [Wallet regression tests](../apps/web/tests/wallet-seat-view.test.tsx)
- **Authentication portals** ([`AuthEntrancePortal.tsx`](../apps/web/src/spatial/AuthEntrancePortal.tsx)): Procedural obsidian and brushed-titanium twin architectural doors accompany the accessible HTML login and registration forms without delaying navigation.
- **Administrator event editor** opens from **Create event** or **Edit event** in the Command centre, under the shared workspace navigation. Event details and seating controls sit beside the live auditorium. On portrait screens the preview sits above the scrolling form. The 3D camera frames the screen and all seats. The 2D plan also works without WebGL. [Editor](../apps/web/src/admin/EventEditorPage.tsx) · [Auditorium preview](../apps/web/src/admin/AuditoriumPreview.tsx)
- The administrator can change room dimensions, screen position, row labels, seats per row and seat width by class. The preview reports both physical seats and ticket capacity. Cinema and theatre seating sections make space for wider seats and longer rows. The assigned-seat capacity comes from the layout and replenished inventory. **Publish event** and **Save changes** submit details and layout together. Confirmed reservations protect the seating layout while staff can continue editing event details. [Layout regression tests](../apps/web/tests/admin-auditorium.test.ts) · [PostgreSQL edit tests](../apps/api/tests/events-manage.db.test.ts)

## Discovery preview

A customer can open **View details ? Experience venue** on the featured performance or any programme card. Fetch the selected event's published layout when requested. Resolve its geometry and unavailable positions with the same function used for booked-ticket inspection. The accessible plan and 3D camera share the resolved layout. General admission capacity and the number of modelled seats are labelled separately. Closing the dialog releases the preview and returns focus to the initiating control. [Browser evidence](screenshots/discovery/venue-preview.png)

## Inline 3D stages, rendering modes and seat comparison

- **Inline 3D page presence**: `InlineVenueStage3D` mounts lazy-loaded WebGL auditoriums directly inside the Featured Events hero on `/events` (`Interactive 3D stage`) and inside the Spatial Command Chamber on `/admin` (`Live 3D hall`), with Overview, Seat View and Showtime Lighting controls and automatic Classic 2D seating plan fallback. `/bookings` and `/offers` render rotatable 3D titanium passes via `TicketRevealWebglCanvas`.
- **Rendering mode preferences**: Customers and administrators can switch between `Auto`, `Cinematic 3D`, `Performance 3D` and `Classic 2D` inside the `Appearance` menu alongside `Dark`, `Light` and `System preference`.
- **Two-seat viewpoint comparison**: `SeatComparisonDialog` (`Compare seats` in the auditorium toolbar) compares any two seats side by side across overall view score (`/100`), Euclidean focal distance in metres, horizontal alignment, vertical angle, sightline clearance, seating class and actual class price, with one-click camera fly-to-seat and the non-certified heuristic disclaimer.
