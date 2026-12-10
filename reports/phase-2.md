# Phase 2 authentication and authorization

Verified on 11 December 2026 on Windows with Node.js 26.5.0, npm 11.17.0, Prisma 7.10.1 and jose 6.3.1.

## Implementation

- Registration validates input with Zod, normalizes the email, hashes passwords with Argon2id and inserts a customer in PostgreSQL. Prisma selects the public response fields. The database unique index settles concurrent inserts. Only Prisma `P2002` on `users_email_key` maps to `409 EMAIL_CONFLICT`.
- Login verifies the submitted password or performs a dummy hash comparison for an absent account. Both invalid credentials cases return `401 INVALID_CREDENTIALS` with the same message.
- The API signs and verifies HS256 bearer tokens with a configured key, issuer and audience. The bearer guard reloads the account by subject and rejects missing accounts or changed roles. The role guard requires a verified identity and returns `403` for insufficient permissions.
- The local operator command uses the same validation, hasher and user repository to create an administrator. It refuses existing email addresses and leaves the original role intact.
- Both authentication routes limit JSON bodies to 8 KiB and use separate process-local request budgets. Auth responses disable caching. The API sets `nosniff`, supports one explicitly configured CORS origin and logs a generated reference for unexpected failures.

The initial users migration supplies the UUID, normalized-email unique index, role enum, timestamps and hash field. The existing Prisma schema and migration files match commit `6b164ea`. [Database design](../docs/DATABASE.md) · [Authentication ADR](../docs/decisions/ADR-003-authentication-and-roles.md)

## API contract

| Method and path           | Required JSON               | Success                      | Error statuses                    |
| ------------------------- | --------------------------- | ---------------------------- | --------------------------------- |
| `POST /api/auth/register` | `name`, `email`, `password` | `201` with `{ user }`        | `400`, `409`, `413`, `429`, `500` |
| `POST /api/auth/login`    | `email`, `password`         | `200` with `{ token, user }` | `400`, `401`, `413`, `429`, `500` |

Both endpoints are public. The user object contains `id`, `name`, `email` and `role`. Errors use `{ error: { code, message } }`. Protected route middleware accepts `Authorization: Bearer <token>` and distinguishes invalid identity from insufficient permissions. The event and booking route bindings belong to their implementation phases. [Requests and responses](../docs/openapi.yaml) · [Operator and environment setup](../README.md#provision-an-administrator)

## Verification

| Command or check                                     | Exit | Passed | Failed | Skipped | Scope                                                                                                                        |
| ---------------------------------------------------- | ---: | -----: | -----: | ------: | ---------------------------------------------------------------------------------------------------------------------------- |
| `npm ci --ignore-scripts --no-audit --no-fund`       |    0 |      — |      — |       — | Clean lockfile install                                                                                                       |
| `npm run db:generate`                                |    0 |      — |      — |       — | Prisma client generation after installation                                                                                  |
| `prisma validate --config apps/api/prisma.config.ts` |    0 |      — |      — |       — | Prisma schema validation with the local environment loaded                                                                   |
| `npm test`                                           |    0 |     40 |      0 |       0 | Seven unit and isolated HTTP test files                                                                                      |
| `npm run test:db`                                    |    0 |     37 |      0 |       0 | Four PostgreSQL test files                                                                                                   |
| `npm run test:coverage`                              |    0 |     77 |      0 |       0 | Both suites in one run with V8 coverage                                                                                      |
| `npm run format:check`                               |    0 |      — |      — |       — | Prettier                                                                                                                     |
| `npm run lint`                                       |    0 |      — |      — |       — | ESLint after correcting an unused fixture parameter                                                                          |
| `npm run typecheck`                                  |    0 |      — |      — |       — | Strict TypeScript across the workspaces and tools                                                                            |
| `npm run build`                                      |    0 |      — |      — |       — | Compiled Express API and Vite production build                                                                               |
| Compiled server and operator smoke check             |    0 |      — |      — |       — | Real PostgreSQL persistence, registration, duplicate handling, login, token validation, expiry, role denial and admin access |
| OpenAPI and CI configuration inspection              |    0 |      — |      — |       — | Parsed YAML, resolved local API references, verified CI generation and PostgreSQL coverage wiring                            |

The ordinary suite passed two registration schema tests, four login and password tests, 16 JWT tests, ten middleware decision tests, five HTTP security tests, two provisioning service tests and one health test. The database suite passed 21 registration cases, ten login cases, five operator and protected workflow cases and the PostgreSQL identity check. The combined run repeats those cases.

The smoke check connected to development PostgreSQL in a read-only transaction and verified the actual database and role. The test fixture refused that development URL. The compiled server rejected a missing signing key before listening. With isolated test configuration, it persisted a customer and issued tokens that were accepted and rejected as expected on test-only routes. The compiled operator created an administrator in that same schema. The fixture cleaned up its generated schema. Development and production databases are outside automated writes.

### Coverage

| V8 scope                                        |  Lines | Branches | Functions | Statements |
| ----------------------------------------------- | -----: | -------: | --------: | ---------: |
| Authentication module under `apps/api/src/auth` | 94.33% |   92.06% |    89.65% |     94.64% |
| Handwritten API source                          | 82.50% |   79.03% |    85.36% |     82.69% |

The auth module exceeded the 90% line and 85% branch targets. The server entry point and operator entry point run in child processes outside Vitest's instrumentation. Their zero coverage in that report is separate from the compiled smoke and CLI integration evidence. Uncovered auth paths include unexpected Prisma and crypto failures and the limiter's address-capacity guard. Generated Prisma code is outside the coverage scope.

The commands write JUnit output to `reports/test-results/` and HTML, LCOV and the JSON summary to `reports/coverage/`. CI runs the combined suite with the isolated PostgreSQL service and uploads both directories. The reported results are local.

The credential scan of Phase 2 changes and commit patches exited `0` with no matches for local credentials, private key blocks or token patterns. Git inspection verified all ten RED and GREEN parent relationships and both required trailers on each new implementation and test commit.

## RED–GREEN evidence

Each RED run exited `1` for the observed reason shown below. Its GREEN commit records the subsequent successful target and regression checks.

| Behaviour                             | RED       | Observed failure                                                            | GREEN     |
| ------------------------------------- | --------- | --------------------------------------------------------------------------- | --------- |
| Customer registration                 | `7c7611d` | Expected `201`, received `404`                                              | `6b164ea` |
| Duplicate normalized email            | `be2f19d` | Expected `409`, received `500`                                              | `4556eb6` |
| Login and token issuance              | `c0eb7ef` | Expected `200`, received `404`                                              | `3a6144a` |
| Signed access token verification      | `801b45e` | Expected a verified identity, received `undefined` from the absent verifier | `c2306ed` |
| Bearer authentication                 | `c84af46` | Expected `401`, received `204`                                              | `adcefd6` |
| Administrator role authorization      | `8bb0abf` | Expected `403`, received `204`                                              | `9a3799f` |
| Operator provisioning                 | `17a2cf3` | Expected exit `0`, the missing command exited `1`                           | `a3eaeca` |
| Authentication rate limiting          | `e4b9c8d` | Expected `429` on attempt 11, received `401`                                | `10285db` |
| CORS allowlist                        | `fd93544` | Expected allowed preflight `204`, received default `200`                    | `97688f1` |
| Secure response and error diagnostics | `53dd8ba` | Missing `Cache-Control` and `X-Request-ID`                                  | `d072626` |

Regression and verification commits record working behaviours and tooling without manufacturing failures.

| Commit    | Evidence                                                                              |
| --------- | ------------------------------------------------------------------------------------- |
| `b580c1d` | Concurrent duplicates, input validation, salted hashes and CUSTOMER assignment        |
| `be7b15a` | Generic credential failures, login validation and token claims                        |
| `caaea0a` | Invalid signatures, algorithms, claims and payload tampering                          |
| `febcfdf` | Bearer parsing and invalidation when the account is missing or changed                |
| `d2f5970` | Operator repeats, invalid input, customer promotion denial and the protected workflow |
| `38371ac` | HTTP hardening regressions and combined coverage in CI                                |
| `fd518cf` | Lint correction in the bearer test fixture                                            |

## Security and interview notes

- **Database uniqueness.** Two requests can both pass an application-side existence check. PostgreSQL's unique index arbitrates the insert, so one request wins and the other receives a sanitized conflict. Registration intentionally signals that the address already exists. Login uses a uniform error and a dummy Argon2id comparison to reduce obvious account-enumeration differences.
- **Password protection.** Argon2id uses 19 MiB, two iterations and parallelism of one. Independent random salts give the same password different hashes. The shared hasher preserves password whitespace. Public response selection omits the hash and error logging omits request and exception contents.
- **Authentication and authorization.** An HS256 signature authenticates the signed claims with a server key. Verification checks algorithm, issuer, audience, required claims, age and expiry. The bearer guard establishes the current identity using PostgreSQL. The role guard applies route permissions to that identity. The default lifetime is 15 minutes. Changing the signing key invalidates earlier tokens.
- **Administrator provisioning.** Host and database permissions control access to the command. The password comes from the operator environment, supplied through a protected prompt or secret store. The command inserts only. The email constraint prevents it from replacing or promoting an existing customer.
- **Test isolation.** The fixture verifies loopback hostname, requested identity and live database and role before any writes. It uses an independent, generated schema and passes the explicit test URL to child processes. Cleanup drops only the schema the fixture successfully created.
- **Operational limits.** Request limits are local to each process and socket peer. Restarts reset the counters. Clients behind one proxy can share a budget, and replicas do not share counts. Authorization reads the current role on every protected request. If the original role is restored before expiry, an earlier token with that role can be valid again. Refresh tokens, per-token revocation, federated login and password recovery are future work.

## Final status

`AUTH-01` and `AUTH-02` are implemented and verified. `AUTH-03` and `AUTH-04` have verified bearer and role middleware on test-only routes. The event and booking modules will verify the required route bindings as each is implemented. The local Phase 2 foundation is ready for that work. [Traceability matrix](../docs/TRACEABILITY.md)

Branch `main` contains the local sequence for review. The latest verified code and test commit is `fd518cf`. The documentation commit that carries this report can be identified with `git log -1 -- reports/phase-2.md`. The only pre-existing untracked item is `0.26.0`. Publication and the original AI history export remain pending. A signing key was generated into the ignored local `.env` without displaying it. Export the original Codex session after closure and review it for permitted redactions before publishing. [History workflow](../prompts/README.md)
