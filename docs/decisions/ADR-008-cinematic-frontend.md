# ADR-008 · Cinematic and real-time frontend

**Status** Static HTML and CSS application verified in Phase 6. Cinematic scenes are planned.

React owns routing, forms, feedback and API state. Phase 6 uses a static CSS entrance and lazy route modules. The authentication, booking and administrator flows expose server-driven states for future video and Three.js scenes. Load each presentation library with the scene that needs it.

Provide static rendering where WebGL is absent and respect reduced motion and keyboard interaction. Keep essential event and ticket text in HTML. Profile media size and frame time on representative devices before expanding effects. [Proposed components](../3D-DESIGN.md)
