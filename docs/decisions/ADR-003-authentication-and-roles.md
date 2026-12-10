# ADR-003 · Authentication and role management

**Status** Accepted for the design.

Hash passwords using Argon2id. Login issues a JWT with subject, issuer, audience and expiration. Pin the signing algorithm and provision a server-only random key. An initial 15-minute lifetime is an Evenity default. Load the user and their current role on protected requests. Keep the SPA token in memory for the initial flow.

Public registration accepts customer fields and assigns `CUSTOMER` server-side. Provision `ADMIN` through an authenticated operational command with database access. Read its password from a protected prompt or secret store, use the same hasher, and make the role change explicit and auditable. Admin permissions apply to the event operations named in the PDF. Booking ownership applies to admins as well.
