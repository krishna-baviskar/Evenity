# Frontend routes and ownership

React Router selects the screen. RequireSession gates customer routes and its adminOnly variant gates the Command Centre. React Query manages server data. A guest can browse before following a booking link through login.

- Public: `/` landing, `/events` discovery, `/login`, `/register`, `/privacy-policy`, `/terms-and-conditions`.
- Signed in: `/favourites`, `/offers`, `/book` (choose an event), `/book/:eventId` and `/events/:eventId` (booking), `/bookings` (wallet), `/bookings/:bookingId/experience` (booked venue).
- Administrator: `/admin` and `/admin/events` (Command Centre), `/admin/events/new` and `/admin/events/:id/edit` (editor).
- Unmatched paths display the missing-page view.

## Implementation

- [App.tsx](../apps/web/src/App.tsx)
- [navigation.tsx](../apps/web/src/auth/navigation.tsx)
- [server-state.ts](../apps/web/src/lib/server-state.ts)

[Documentation index](README.md)
