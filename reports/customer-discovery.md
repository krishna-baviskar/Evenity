# Customer Events discovery

The authenticated /events route uses the existing customer shell, theme controls, programme artwork and API. The full-width hero uses the stored banner, then poster, then category artwork. Search results, favourites and the booking chooser retain their individual event actions.

## Collections

- 3D Spotlight opens the existing booking venue for an assigned-seating performance.
- Top 10 and Trending use reserved inventory for future performances, calculated as total capacity minus available seats. Replenishment increases both values. The ranking describes current reservations across the booking period. Trending applies the selected category to the same measure.
- Recently Added orders future events by their creation timestamp. View all opens the catalogue sorted by recency.
- Upcoming Live Experiences uses the API's upcoming order and the existing booking and favourite controls.

## Browser evidence

The discovery browser test publishes events through the administrator API and reserves tickets in an isolated PostgreSQL schema. The catalogues pictured below contain those test performances. The test checks independent carousel movement, booking identity, tablet and mobile overflow, and reduced-motion scrolling. The full-page screenshot capture expands the authenticated shell's internal scroll container for capture.

[Desktop dark](../docs/screenshots/customer-discovery/desktop-dark.png) · [Desktop light](../docs/screenshots/customer-discovery/desktop-light.png) · [Mobile](../docs/screenshots/customer-discovery/mobile.png) · [Carousel recording](../docs/screenshots/customer-discovery/carousel-navigation.webm)

[Hero](../docs/screenshots/customer-discovery/hero.png) · [Categories](../docs/screenshots/customer-discovery/categories.png) · [3D Spotlight](../docs/screenshots/customer-discovery/collection-1.png) · [Ranked](../docs/screenshots/customer-discovery/collection-2.png) · [Trending](../docs/screenshots/customer-discovery/collection-3.png) · [Recently Added](../docs/screenshots/customer-discovery/collection-4.png) · [Upcoming](../docs/screenshots/customer-discovery/collection-5.png)

## Changed code

- apps/web/src/events/EventsPage.tsx
- apps/web/src/events/FeaturedEvents.tsx
- apps/web/src/events/DiscoveryCollections.tsx
- apps/web/src/events/discovery.css
- apps/web/tests/discovery-collections.test.tsx
- apps/web/tests/discovery.test.tsx
- tests/e2e/discovery-evidence.spec.ts
- tests/e2e/publication-flow.ts
