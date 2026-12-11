# Cinema reconstruction · first visual gate

## Implementation map

The first gate covers the authenticated cinema on `/book/:eventId` and its existing alias `/events/:eventId`. The five supplied Reelhaus frames guide the overview, preview, quality overlay and two dialogs. The Phase 7 cinema capture shows the starting point.

| Area                      | Change at this gate                                                                                                               | Existing foundation                                                                               |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Customer booking          | A viewport-sized cinema with scoped navigation, theme, controls, review and receipt                                               | Event discovery query, session, quantity validation, currency arithmetic and booking workflow     |
| Cinema rendering          | Curved projection, original screen artwork, upholstered seat instances, interior lighting, stepped aisles and panel-aware cameras | Configured blocks, generated seat coordinates, deterministic sightline and recommendation engines |
| Inventory                 | Link selectable seats and class counts to the event's seat map                                                                    | Existing seat-map API, booking endpoint, database locks and historical prices                     |
| Fallback and other routes | Retain Classic booking and the existing public, administrator and other venue presentations                                       | Existing routes, role checks, ticket wallet and post-booking experience                           |
| Evidence                  | Capture the running application at 1440 × 900 using isolated PostgreSQL data                                                      | Playwright, the test role and the real Express API                                                |

Developer visual review precedes work on the district, additional venues, wallet and administrator redesign.
