# Data handling

Account records can contain name, email, password hash, avatar URL and linked provider identity. Booking, check-in, notification and audit records describe user activity. Use isolated test accounts for screenshots and avoid publishing ticket payloads, bearer tokens, production exports or personal session traces. The public policy and contact configuration are maintained in the frontend.

## Implementation

- [schema.prisma](../apps/api/prisma/schema.prisma)
- [PrivacyPolicyPage.tsx](../apps/web/src/legal/PrivacyPolicyPage.tsx)
- [legalContact.tsx](../apps/web/src/legal/legalContact.tsx)
- [README.md](../prompts/README.md)

[Documentation index](README.md)
