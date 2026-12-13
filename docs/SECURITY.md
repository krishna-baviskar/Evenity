# Security boundaries

Keep signing keys, database credentials and TMDB bearer tokens server-side. Authentication endpoints rate-limit requests and validate payloads. Role checks protect administrative operations and ownership checks protect personal bookings. Google credentials use single-use challenges. Sandbox webhooks use a signature over the original body. These mechanisms do not establish an independent security certification.

## Implementation

- [rate-limit.ts](../apps/api/src/auth/rate-limit.ts)
- [access.ts](../apps/api/src/auth/access.ts)
- [google.ts](../apps/api/src/auth/google.ts)
- [ticket-tokens.ts](../apps/api/src/commerce/ticket-tokens.ts)

[Documentation index](README.md)
