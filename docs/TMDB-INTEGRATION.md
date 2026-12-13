# Movie metadata and catalogue imports

The API-side TMDB client retrieves metadata. Normalization and catalogue generation are separate from persistence. Operators can check configuration and dry-run an import before creating demonstration performances. Metadata sync and inventory changes are separate operations. The [catalogue runbook](CATALOGUE-IMPORT.md) describes targeting and verification.

```mermaid
flowchart LR
  TMDB[Movie metadata] --> Normalize[Normalize fields]
  Normalize --> Plan[Plan catalogue and showtimes]
  Plan --> Review[Dry run]
  Plan --> Persist[Import command]
  Persist --> DB[(PostgreSQL)]
```

## Implementation

- [client.ts](../apps/api/src/integrations/tmdb/client.ts)
- [normalizer.ts](../apps/api/src/integrations/tmdb/normalizer.ts)
- [catalogue-persistence.ts](../apps/api/src/catalogue/catalogue-persistence.ts)

[Documentation index](README.md)
