# Venues, halls and performances

A venue can contain multiple halls. The administrator uses the editor and Venue Studio to configure the performance layout. Assigned seating needs persistent seat identifiers shared by inventory and the visual seat plan. A client-side preview alone cannot publish capacity or claim a seat.

## Implementation

- [router.ts](../apps/api/src/venues/router.ts)
- [venue-seating.ts](../apps/api/src/events/venue-seating.ts)
- [AdminVenueBuilder.tsx](../apps/web/src/spatial/AdminVenueBuilder.tsx)

[Documentation index](README.md)
