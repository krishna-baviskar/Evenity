# Performance investigation

Vite splits React, Three.js, React Three Fiber and GSAP vendor chunks. Inspect a production build when comparing route costs. Landing frames use a cache, and seating blocks use instancing to reduce repeated draw work. Measure with the same venue, viewport, motion mode and graphics hardware before comparing results. CI pass status does not measure frame rate or field Core Web Vitals.

## Implementation

- [vite.config.ts](../apps/web/vite.config.ts)
- [frameLoader.ts](../apps/web/src/lib/landing/frameLoader.ts)
- [SeatingBlockInstanced.tsx](../apps/web/src/spatial/components/SeatingBlockInstanced.tsx)

[Documentation index](README.md)
