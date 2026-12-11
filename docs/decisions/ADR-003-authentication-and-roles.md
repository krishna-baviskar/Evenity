# ADR-003 · Authentication and role management

**Status** Authentication implemented in Phase 2. Event authorization verified in Phase 3 and booking and replenishment authorization verified in Phase 4.

Use Argon2id with independent salts, 19 MiB of memory, two iterations and parallelism of one. Login verifies a dummy hash for unknown accounts and returns the same error for both credential failures. Login signs HS256 access tokens with a server-only random key. Required claims include user ID, role, issuer, audience, issue time and expiry. The default lifetime is 15 minutes.

The bearer guard verifies the token before querying the current account. Deleted users and mismatched roles receive `401`. Authorization checks the verified identity separately. A token with an old role can be used again if the original role is restored before expiry. Key rotation invalidates all tokens signed with the previous key. The initial SPA will keep tokens in memory.

Public registration assigns `CUSTOMER` server-side. The operator command creates new `ADMIN` rows using the same password policy, hasher and email constraint. Host and database permissions control access to provisioning. Existing accounts retain their roles. All event operations require a current account with a valid access token. Creation, update, deletion and seat replenishment additionally require `ADMIN`. Customers and administrators can book. The server takes the booking owner from the verified account, and a restrictive foreign key protects the account reference. Future cancellation will enforce ownership for both roles. [Booking authorization evidence](../../reports/phase-4.md)

Phase 2 uses process-local request limits by socket address and an exact optional CORS origin. A deployment with multiple replicas can enforce shared limits at a trusted ingress. Refresh tokens, federated login, password recovery and per-token revocation remain future enhancements.
