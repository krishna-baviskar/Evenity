# Assessment requirements

The four-page **TDD Kata: Event Ticket Booking System** PDF from Incubyte is the source for the mandatory and brownie-point requirements. Page numbers refer to the supplied PDF. The Evenity phase briefs govern the foundation and project enhancements. The traceability matrix links the React routes, API operations and verification for the assessment. [Traceability](TRACEABILITY.md)

## Mandatory requirements

| ID        | PDF page | Requirement                                                                                                                                                          |
| --------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API-01    | 1        | Serve the REST API with one permitted backend stack. Evenity selects Node.js, TypeScript and Express.                                                                |
| API-02    | 1        | Use a real database. Evenity selects PostgreSQL.                                                                                                                     |
| AUTH-01   | 1        | Register a user.                                                                                                                                                     |
| AUTH-02   | 1        | Log in a registered user.                                                                                                                                            |
| AUTH-03   | 1        | Use token authentication on every event and booking route, including event listing and search.                                                                       |
| AUTH-04   | 1        | Restrict event create, update, delete and seat additions to admins.                                                                                                  |
| EVT-01    | 1        | Create an event with a unique ID and event code, name, venue, category, date and time, ticket price and available seats.                                             |
| EVT-02    | 1        | List all upcoming events.                                                                                                                                            |
| EVT-03    | 1        | Update event details.                                                                                                                                                |
| EVT-04    | 1        | Delete an event.                                                                                                                                                     |
| EVT-05    | 2        | Reject duplicate event codes on creation and update with a clear error.                                                                                              |
| SEARCH-01 | 1        | Search events by name.                                                                                                                                               |
| SEARCH-02 | 1        | Search events by venue.                                                                                                                                              |
| SEARCH-03 | 1        | Filter events by category.                                                                                                                                           |
| SEARCH-04 | 1        | Filter events by date range.                                                                                                                                         |
| SEARCH-05 | 1        | Filter events by price range.                                                                                                                                        |
| BOOK-01   | 1        | Book the number of tickets supplied in `{ "tickets": 2 }` and decrease available seats by that number.                                                               |
| BOOK-02   | 2        | Require a whole ticket count of at least one and at most the available seats. Invalid requests leave availability unchanged and return a clear error.                |
| BOOK-03   | 2        | Prevent booking an event whose scheduled date and time has passed.                                                                                                   |
| BOOK-04   | 2        | Store each successful booking with user, event, tickets, total at the booking-time unit price, booking time and confirmed or cancelled status.                       |
| BOOK-05   | 1        | List only the logged-in user’s bookings.                                                                                                                             |
| SEAT-01   | 1        | Add seats to an event using a body such as `{ "seats": 50 }`.                                                                                                        |
| CANCEL-01 | 1–2      | Allow cancellation only by the user who placed the booking.                                                                                                          |
| CANCEL-02 | 2        | Allow cancellation only before the event starts.                                                                                                                     |
| CANCEL-03 | 2        | Mark the booking cancelled and return its tickets to availability.                                                                                                   |
| CANCEL-04 | 2        | Prevent cancelling the same booking twice.                                                                                                                           |
| UI-01     | 2        | Build a single-page application with HTML5, CSS3, Tailwind and React that interacts with the API.                                                                    |
| UI-02     | 2        | Provide registration and login forms.                                                                                                                                |
| UI-03     | 2        | Provide a dashboard or homepage displaying upcoming events.                                                                                                          |
| UI-04     | 2        | Provide event search and filters.                                                                                                                                    |
| UI-05     | 2        | Provide a Book control and ticket quantity selection. Disable the control when sold out or started.                                                                  |
| UI-06     | 2        | Provide a My Bookings page with Cancel controls for bookings eligible for cancellation.                                                                              |
| UI-07     | 2        | Provide admin forms to add, update and delete events and add seats.                                                                                                  |
| UI-08     | 2        | Deliver a visually appealing and responsive application with a usable experience.                                                                                    |
| PROC-01   | 2        | Write tests before functionality and show Red-Green-Refactor in Git, especially for backend logic.                                                                   |
| PROC-02   | 2        | Aim for high coverage using meaningful test cases.                                                                                                                   |
| PROC-03   | 2        | Use readable, documented and maintainable code with meaningful names and pragmatic SOLID practices.                                                                  |
| GIT-01    | 3        | Use Git and make frequent, descriptive commits documenting the development journey.                                                                                  |
| GIT-02    | 4        | Start a new repository with a first commit dated after receipt of the assessment. Avoid reusing earlier kata repositories.                                           |
| GIT-03    | 4        | Submit original work. Plagiarism and copying other solutions are forbidden.                                                                                          |
| AI-01     | 3        | Use AI transparently and include an AI co-author trailer in every commit where an AI tool contributed. The PDF example specifies two empty lines before the trailer. |
| AI-02     | 3        | Include a detailed My AI Usage section identifying tools, how they were used and the developer’s reflection.                                                         |
| AI-03     | 3–4      | Provide every relevant original AI session in root prompts/ or as public share links. See the preservation rules below.                                              |
| AI-04     | 3        | Be ready to discuss how AI was used during the interview.                                                                                                            |
| DOC-01    | 3        | Explain the project and provide local setup and run instructions for both backend and frontend.                                                                      |
| DOC-02    | 3        | Include screenshots of the final application in the README.                                                                                                          |
| DOC-03    | 3        | Provide a test report showing the actual test-suite results.                                                                                                         |
| SUB-01    | 3–4      | Submit a public GitHub repository link or a Git bundle.                                                                                                              |
| SUB-02    | 4        | For the bundle route, commit all work, create a bundle of all refs, verify it, and upload it through the assessment channel.                                         |

The PDF accepts Express or NestJS with Node.js and TypeScript, Django or FastAPI with Python, or Rails with Ruby. It names PostgreSQL, MongoDB and SQLite as examples of real databases.

### Required API

| Method | Path                        | Access                              |
| ------ | --------------------------- | ----------------------------------- |
| POST   | `/api/auth/register`        | Public                              |
| POST   | `/api/auth/login`           | Public                              |
| POST   | `/api/events`               | Admin                               |
| GET    | `/api/events`               | Authenticated                       |
| GET    | `/api/events/search`        | Authenticated                       |
| PUT    | `/api/events/:id`           | Admin                               |
| DELETE | `/api/events/:id`           | Admin                               |
| POST   | `/api/events/:id/book`      | Authenticated                       |
| POST   | `/api/events/:id/add-seats` | Admin                               |
| GET    | `/api/bookings/me`          | Authenticated, scoped to the caller |
| POST   | `/api/bookings/:id/cancel`  | Authenticated, booking owner only   |

Evenity uses `tickets` for booking and `seats` for replenishment, as shown on page 1. Both customer and administrator identities may book and manage their own bookings. Page 2 sets a time limit for booking and cancellation. Both operations require the event to start strictly after the clock sampled under lock. Administrators can replenish any active event. Logical deletion is available when the event has zero confirmed bookings. The history API retains those tickets and shows current event metadata alongside their persisted prices. [OpenAPI contract](openapi.yaml) · [Deletion decision](decisions/ADR-006-event-deletion.md) · [Backend verification](../reports/phase-5.md)

### AI history

Keep all assessment sessions in their original export or save format, including `.md`, `.json`, `.jsonl` or `.txt`, or list permitted public share links under `prompts/`. Credentials, personal information and local file paths may be redacted. If the tool cannot export or store history, put the complete conversation in a file under `prompts/` and name the tool. Summarised or otherwise edited histories may lead to rejection. See the [export and review steps](../prompts/README.md).

## Optional assessment brownie point

| ID     | PDF page | Requirement                                                                   |
| ------ | -------- | ----------------------------------------------------------------------------- |
| OPT-01 | 3–4      | Optionally provide a link to a deployed, live application for brownie points. |

## Evenity enhancements

These come from the Evenity brief and design, with implementation scheduled after the foundation.

| ID     | Enhancement                                                                                          |
| ------ | ---------------------------------------------------------------------------------------------------- |
| ENH-01 | Apply Evenity’s 3D presentation to landing, account, discovery, checkout, wallet and admin surfaces. |
| ENH-02 | Support keyboard, reduced-motion and non-WebGL access to all core flows.                             |
| ENH-03 | Enforce inventory consistency under concurrent changes using PostgreSQL transactions.                |
| ENH-04 | Add a Booking Integrity Engine, a 3D Reliability Lab and transparent booking transaction history.    |

Phase 6 adds the client booking lifecycle, uncertain-outcome reconciliation and a read-only inventory audit. The 3D Reliability Lab and durable request replay remain future enhancements. [Phase 6 report](../reports/phase-6.md)

See [architecture](ARCHITECTURE.md) and the [decisions](decisions/) for assumptions about start times, deletion, roles, price and inventory.
