# ADR-002 · PostgreSQL and Prisma

**Status** Implemented for users and events. Booking persistence is planned.

The assessment requires a real database. Use PostgreSQL for ownership constraints, unique event codes, row locks and atomic inventory changes. Use Prisma for typed queries and migrations, with reviewed SQL migrations for database checks. Parameterize raw SQL used for row locks and share the transaction client across repositories.

Phase 1 introduced separate Compose services for development and test. Phase 2 added the user model and Phase 3 added the event UUID, global code index, database checks and partial active discovery index. The isolated integration fixtures apply the versioned migrations using the test role. [Database design](../DATABASE.md)
