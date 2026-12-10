# Cinematic 3D design

Evenity’s planned palette uses obsidian black (`#100d17`), electric violet (`#a98bff`) and metallic silver (`#e4e2eb`). Use holographic glass and depth in presentation layers. Keep labels and controls on opaque high-contrast surfaces. Use Instrument Sans for the interface and Space Mono for ticket codes and measured lab values.

## Experience

The public landing page will introduce the brand and point users to registration and sign-in. Authenticated discovery will present browse and filter controls alongside optional event portals. Booking uses a quantity and confirmation form, with an optional ticket scene driven by the confirmed API result. The wallet exposes digital tickets and history in an accessible list. Admin forms manage events and inventory, with spatial presentation around the controls. The Reliability Lab can visualize outcomes from verified inventory scenarios and recorded movements.

| Proposed component       | Role                                                                                                |
| ------------------------ | --------------------------------------------------------------------------------------------------- |
| `SpatialLayout`          | Provide a semantic page shell with a reserved canvas region.                                        |
| `CinematicBackground`    | Load optimized video with a static poster and decorative treatment.                                 |
| `SceneTransitionManager` | Coordinate optional scene handoffs with navigation and focus changes.                               |
| `InteractiveTicket3D`    | Present a ticket visualization while HTML exposes its essential information.                        |
| `EventPortal3D`          | Decorate event cards whose links and buttons remain native controls.                                |
| `HolographicPanel`       | Provide glass styling around readable content on an opaque surface.                                 |
| `SpatialNavigation`      | Add spatial styling to native links and persistent navigation states.                               |
| `BookingSuccessScene`    | Render a short celebration after a confirmed booking response.                                      |
| `AdaptiveQualityManager` | Choose a rendering tier from reduced-motion preferences, device capability and measured frame cost. |
| `AccessibleFallback`     | Render a static presentation when motion or WebGL is disabled or initialization fails.              |

## Asset and runtime plan

1. Generate cinematic footage after product flows are tested. Record provenance, generation tool and usage rights.
2. Encode responsive WebM and MP4 assets. Create posters and load media when the user reaches the relevant scene. Measure asset size and loading cost on mobile.
3. Use GSAP ScrollTrigger for optional scroll-driven effects, React Three Fiber and Drei for Three.js scenes, and Motion for short interface transitions. Dispose render resources on navigation and handle WebGL context loss.
4. Integrate scenes with React state. Send mutations through the same API client and form actions used by the static experience.

Use visible focus and semantic headings. Announce booking and validation results, honor reduced motion and provide pause controls for continuous decorative motion. Test account, dashboard, booking and admin flows with WebGL off, media failures, mobile viewports and a keyboard. Load the functional UI before optional assets.

Phase 1 records the plan. Asset production and interface implementation start in later phases.
