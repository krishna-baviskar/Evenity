# From publication to admission

The assessment requires inventory to stay consistent while customers and administrators act independently. Modular boundaries put UI selection, HTTP validation and transactional inventory updates in separate layers. The publication evidence follows one event UUID from an administrator’s change to customer booking and cancellation. Event-row locking trades parallelism within one performance for a simpler consistency boundary.

Deployment history records the introduction of separate Vercel services (`095a375`) followed by an explicit output directory (`83c534d`). The current manifest identifies the Express entry point and API output root. Those revisions establish the configuration sequence. They do not establish the duration or impact of a production incident.

A useful next measurement is lock wait time under concentrated demand for one performance. Compare it with the same request volume distributed across performances before considering finer-grained locks.

## Implementation

- [event-publication.md](../reports/event-publication.md)
- [event-lock.ts](../apps/api/src/events/event-lock.ts)
- [vercel.json](../vercel.json)

[Documentation index](README.md)
