# Vercel deployment

The root service configuration sends `/api` and `/api/*` to Express before the web catch-all. The API entry is `src/index.mts`, with output directory `.` relative to `apps/api`. The web service serves Vite’s `dist` and rewrites page requests to `index.html`. Apply schema migrations through a separately authorized operational step. Deployment status and dashboard secrets cannot be inferred from the manifest.

```mermaid
flowchart TD
  Request[Incoming request] --> Match{API path?}
  Match -->|Yes| Express[Express service]
  Match -->|No| Vite[Vite service]
  Express --> DB[(PostgreSQL)]
  Vite --> SPA[Static asset or SPA entry]
```

## Implementation

- [vercel.json](../vercel.json)
- [index.mts](../apps/api/src/index.mts)
- [package.json](../apps/api/package.json)
- [vite.config.ts](../apps/web/vite.config.ts)

[Documentation index](README.md)
