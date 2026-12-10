# ADR-002 · PostgreSQL and Prisma

**Status** Accepted for the design.

The assessment requires a real database. Use PostgreSQL for ownership constraints, unique event codes, row locks and atomic inventory changes. Use Prisma for typed queries and migrations, with reviewed SQL migrations for database checks. Parameterize raw SQL used for row locks and share the transaction client across repositories.

Introduce Prisma with the first persisted behaviour. Phase 1 uses a PostgreSQL driver in the infrastructure test and provisions separate Compose services for development and test.
