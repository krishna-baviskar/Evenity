# Command Centre

The administrator workspace separates event editing and venue layout from operational reporting. Its server endpoints include booking lookup, check-in statistics, analytics, CSV export, review moderation and audit-log reads. Authorization is enforced in the API independently of the navigation tabs.

## Implementation

- [AdminEventsPage.tsx](../apps/web/src/admin/AdminEventsPage.tsx)
- [EventEditorPage.tsx](../apps/web/src/admin/EventEditorPage.tsx)
- [AdminOperationsSuite.tsx](../apps/web/src/admin/AdminOperationsSuite.tsx)
- [admin-operations.ts](../apps/api/src/commerce/admin-operations.ts)

[Documentation index](README.md)
