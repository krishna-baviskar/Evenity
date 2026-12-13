# Role and ownership boundaries

Public event reads live under `/api/public/events`. Protected routers resolve an active user before serving personal data. Administrator middleware guards publication and operations. For cancellation, a valid booking ID alone is insufficient: the repository looks up the booking under the caller’s user ID before taking locks.

## Implementation

- [access.ts](../apps/api/src/auth/access.ts)
- [router.ts](../apps/api/src/events/router.ts)
- [cancel-booking.ts](../apps/api/src/bookings/cancel-booking.ts)
- [admin-operations.ts](../apps/api/src/commerce/admin-operations.ts)

[Documentation index](README.md)
