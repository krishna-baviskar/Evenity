# API request lifecycle

The application factory receives database, clock and token configuration. A router checks identity and role where required, parses request data and hands the operation to the domain module. Transaction code owns the commit boundary. HTTP error middleware translates recognized failures into client responses.

```mermaid
sequenceDiagram
  participant UI as React client
  participant API as Express router
  participant Domain as Booking service
  participant DB as PostgreSQL
  UI->>API: Submit booking with bearer token
  API->>Domain: Validated identity and booking input
  Domain->>DB: Lock event and commit reservation
  DB-->>Domain: Booking and inventory
  Domain-->>API: Booking view
  API-->>UI: HTTP response
```

## Implementation

- [app.ts](../apps/api/src/app.ts)
- [errors.ts](../apps/api/src/http/errors.ts)
- [event-lock.ts](../apps/api/src/events/event-lock.ts)

[Documentation index](README.md)
