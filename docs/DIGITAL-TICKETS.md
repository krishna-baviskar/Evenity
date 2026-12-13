# Tickets and admission

Booking creates issued tickets. The wallet opens a digital pass containing ticket information. The scan endpoint verifies the signed ticket token, records admission and exposes check-in statistics to administrators. Treat the QR payload as a credential when sharing screenshots.

## Implementation

- [ticket-tokens.ts](../apps/api/src/commerce/ticket-tokens.ts)
- [admin-operations.ts](../apps/api/src/commerce/admin-operations.ts)
- [DigitalPassDialog.tsx](../apps/web/src/bookings/DigitalPassDialog.tsx)

[Documentation index](README.md)
