# Cinematic 3D design

The functional app uses Obsidian (`#090910`), Electric Violet (`#7C3AED`), Lavender (`#C6A6FF`), Platinum (`#F5F5F7`) and Emerald (`#22C55E`). Geist is the body face and Bricolage Grotesque is the display face. The static CSS entrance uses layered gradients and perspective. Use glass and depth around the high-contrast surfaces that hold controls. Keep the same design tokens when adding scene assets.

## Experience

The landing page introduces the brand and points users to registration, sign-in and discovery. Authenticated discovery offers event search and filters. Booking uses a quantity and confirmation form, and the wallet exposes digital tickets and history. Admin forms manage upcoming events and inventory. These HTML interfaces work with WebGL disabled and reduced motion enabled. [Browser verification](../reports/phase-6.md)

## Phase 6 integration points

| Future experience                                            | Functional interface                                                                                                                                                                                               |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Arena entrance, concert, stadium, conference and theatre     | Landing `data-scene` containers and category links lead to the existing authenticated filters.                                                                                                                     |
| Animated login doors and signup environment                  | `AuthState.stage` reports validation, authentication, confirmed roles and expiry. Signup navigates to sign-in after the account is created. Door presentation can consume the stage and never needs access tokens. |
| First-person hands, ticket counter and simulated transaction | `useBookingWorkflow` reports quantity selection, review and submission. HTML controls remain the input surface. Label the future transaction treatment as a simulation.                                            |
| Ticket printer and three-dimensional reveal                  | The `CONFIRMED` stage supplies the committed `BookingResponse` to `TicketCard`. Use the same fields for the printer, ticket reveal and reference.                                                                  |
| Interactive wallet                                           | Owner-scoped history supplies the same data to the accessible ticket collection. Cancellation uses the native confirmation dialog and committed booking status.                                                    |
| Administrator avatar and holographic command centre          | The form controls and admin API functions expose publication progress and committed event data. An animation can follow those responses and query refreshes.                                                       |
| Reliability Lab                                              | The audit produces versioned JSON with inventory and booking discrepancies. The browser suite supplies verified examples of contention, lost responses and seat restoration.                                       |

Load cinematic modules separately from the protected page bundles. Retain the static view for lightweight or reduced-motion experiences. Keep navigation, keyboard focus, status announcements and user data in the HTML application. [Authentication state](../apps/web/src/auth/session.tsx) · [Booking lifecycle](../apps/web/src/bookings/booking-state.ts)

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

## Booking and replenishment states

Event discovery supplies current availability and schedule. The ticket counter submits `{ "tickets": 2 }` to `POST /api/events/:id/book` using the bearer token. It reads the booking reference, ticket count, booking timestamp and INR price snapshot from `booking`, and the event name, venue and start time from `event`. Format the decimal `totalPriceMinor` string with exact integer arithmetic and display the event timezone. [OpenAPI contract](openapi.yaml)

| State                  | Interface behavior                                                                                                                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Idle                   | Offer booking for an upcoming event with availability.                                                                                                                                                       |
| Selecting quantity     | Use a labeled whole-number input and show the available count from discovery.                                                                                                                                |
| Validating             | Check the positive integer and announce field errors. Use `400 INVALID_INPUT` or `INVALID_JSON` to return focus to the form.                                                                                 |
| Processing             | Submit once and disable resubmission while the response is pending. Optional counter and processing scenes follow this state.                                                                                |
| Confirmed              | Enter only after `201` with `booking.status` equal to `CONFIRMED`. Announce the result, show an HTML ticket and optionally animate the ticket reveal.                                                        |
| Insufficient inventory | On `409 INSUFFICIENT_SEATS`, refresh availability and let the user change the quantity.                                                                                                                      |
| Event unavailable      | On `404 EVENT_NOT_FOUND` or `409 EVENT_ALREADY_STARTED`, refresh discovery and return focus to an event selection control.                                                                                   |
| Unauthorized           | On `401 AUTHENTICATION_REQUIRED`, prompt for sign-in. Show a permissions message on `403` in the administrator inventory flow.                                                                               |
| Recoverable error      | Keep the selection visible and explain the failure. Surface `X-Request-ID` for an internal error. Treat transport failures as uncertain outcomes and require a deliberate user decision before resubmission. |

Launch the ticket success scene after the backend has committed and sent its confirmation. Label payment visuals as a simulation. Use the confirmed booking response for the reveal and reload owner-scoped history when opening the wallet. Reserve focus, status announcements and controls in HTML for keyboard, reduced-motion and non-WebGL use.

The administrator inventory interface sends `{ "seats": 50 }` to `POST /api/events/:id/add-seats`. Update both displayed counters from the committed `200` response. A `409 INVENTORY_LIMIT_EXCEEDED` keeps the controls available for a smaller addition. `409 EVENT_HAS_ACTIVE_BOOKINGS` on event deletion leaves the event visible in the control room. [OpenAPI contract](openapi.yaml)

## Ticket wallet and cancellation

Load `GET /api/bookings/me` with the bearer token. Use `id` for the ticket reference and `eventId` for the related event. Show event name, venue, category, date and time, quantity, `status` and exact total from the record. Use integer arithmetic on `totalPriceMinor` and label the display timezone. The event fields are current. The price and quantity come from the booking. Include past events, retained deleted events and cancelled tickets. Display the same interactive controls and status text in a conventional list and the optional holographic ticket view. [OpenAPI contract](openapi.yaml)

Offer the Cancel control for a confirmed ticket whose displayed event start is still upcoming. The server decides eligibility using the current schedule and its clock. Submit `POST /api/bookings/:id/cancel` with an absent body or `{}`. In the optional scene, move the selected ticket to a cancellation counter and animate the hand placing it into the terminal. Open the same HTML confirmation dialog in either presentation and run a pending animation while the request is in flight. Cancellation represents a ticket and inventory change. [Cancellation contract](openapi.yaml)

| Wallet state              | Trigger and response                                                                                                                                             |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Loading                   | Fetch history. Announce progress and keep the list region available.                                                                                             |
| Ready                     | Render the returned tickets in server order. Offer upcoming and historical views.                                                                                |
| Empty history             | Show an empty list state when `bookings` is empty, with a link to discover events.                                                                               |
| Selected ticket           | Show the ticket reference, event details, exact amount, status and available actions.                                                                            |
| Cancellation confirmation | Display the start-time rule and seat release in a labeled dialog with confirm and dismiss controls.                                                              |
| Cancelling                | Keep the current ticket state, disable repeat confirmation and announce that processing is underway.                                                             |
| Cancelled                 | On committed `200` with status `CANCELLED`, update the ticket and timestamp, announce success and refresh history and event inventory.                           |
| Already cancelled         | On `409 BOOKING_ALREADY_CANCELLED`, explain the existing cancellation and refresh history to reconcile the ticket.                                               |
| Event started             | On `409 EVENT_ALREADY_STARTED`, keep the confirmed state, announce the reason and refresh the event schedule.                                                    |
| Unauthorized              | On `401 AUTHENTICATION_REQUIRED`, clear the private wallet view and prompt for sign-in.                                                                          |
| Recoverable error         | On an unavailable booking, transport failure or `500`, show the rejection and refresh history before offering another attempt. Show `X-Request-ID` when present. |

Render the cancellation success animation after the API returns the committed result. Keep the confirmation and feedback usable with keyboard input, reduced motion and WebGL disabled. Restore focus to the ticket or its nearest remaining action after the dialog closes. [Transaction decision](decisions/ADR-004-transactional-booking.md)

## Asset and runtime plan

1. Generate cinematic footage after product flows are tested. Record provenance, generation tool and usage rights.
2. Encode responsive WebM and MP4 assets. Create posters and load media when the user reaches the relevant scene. Measure asset size and loading cost on mobile.
3. Use GSAP ScrollTrigger for optional scroll-driven effects, React Three Fiber and Drei for Three.js scenes, and Motion for short interface transitions. Dispose render resources on navigation and handle WebGL context loss.
4. Integrate scenes with React state. Send mutations through the same API client and form actions used by the static experience.

Use visible focus and semantic headings. Announce booking and validation results, honor reduced motion and provide pause controls for continuous decorative motion. Test account, dashboard, booking and admin flows with WebGL off, media failures, mobile viewports and a keyboard. Load the functional UI before optional assets.

Phase 1 records the plan. Asset production and interface implementation start in later phases.
