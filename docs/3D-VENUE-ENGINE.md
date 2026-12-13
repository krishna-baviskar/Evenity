# 3D venue rendering

Venue templates describe seating blocks and stage arrangements. The resolver selects a layout, instanced geometry renders seating and camera controls support inspection. The Smart Seat Finder and sightline scoring help choose seats. The booking server checks availability again when the selection is submitted. Classic mode provides an alternative to the WebGL path.

```mermaid
flowchart TD
  Event[Published performance] --> Layout[Resolve venue layout]
  Layout --> Classic[Classic selection]
  Layout --> Scene[WebGL scene and camera]
  Classic --> Choice[Seat selection]
  Scene --> Choice
  Choice --> API[Server inventory check]
```

## Implementation

- [venue-resolver.ts](../apps/web/src/spatial/venue-resolver.ts)
- [SeatingBlockInstanced.tsx](../apps/web/src/spatial/components/SeatingBlockInstanced.tsx)
- [smart-seat-finder.ts](../apps/web/src/spatial/smart-seat-finder.ts)
- [experience-mode.tsx](../apps/web/src/spatial/experience-mode.tsx)
- [3D-DESIGN.md](../docs/3D-DESIGN.md)

[Documentation index](README.md)
