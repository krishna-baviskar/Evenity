# Phase 1 verification

Verified on 11 December 2026 in the Windows workspace using Node.js 26.5.0, npm 11.17.0 and Windows PowerShell 5.1. The database rerun used Docker Engine 29.10.1, Compose 5.8.1 and PostgreSQL 18.7. CI targets Node.js 24. The dependency lockfile was checked against the engine ranges for both Node versions.

## Foundation delivered

- Root instructions and setup in [AGENTS.md](../AGENTS.md) and [README.md](../README.md), plus npm workspaces, a lockfile, strict TypeScript, ESLint, Prettier, environment examples and Git retention rules.
- [Express API](../apps/api/) with a health endpoint and test, [React and Vite entry point](../apps/web/), and [shared types](../packages/contracts/).
- [Docker Compose](../docker-compose.yml) for PostgreSQL 18, with development and test services on separate loopback ports. The development volume persists and the test service uses temporary storage.
- [Vitest configuration](../vitest.config.ts), an independent [PostgreSQL suite](../vitest.db.config.ts), and a [GitHub Actions workflow](../.github/workflows/ci.yml) for quality checks, database verification, builds and report artifacts.
- [Requirements](../docs/REQUIREMENTS.md) and [traceability](../docs/TRACEABILITY.md) from all four PDF pages. The matrix covers 49 mandatory entries, one optional deployment entry and four Evenity enhancements. It preserves all 11 assessed API methods and paths.
- [Architecture](../docs/ARCHITECTURE.md), [database design](../docs/DATABASE.md), [eight decisions](../docs/decisions/), the [TDD plan](../docs/TDD-PLAN.md), [Git workflow](../docs/GIT-WORKFLOW.md) and [3D design](../docs/3D-DESIGN.md).
- [Codex history exporter](../scripts/export-codex-history.ps1) and a [conversation review workflow](../prompts/README.md). Reserved directories hold future reviewed chats, screenshots, web tests and end-to-end tests.

Planned design choices include event-level row locks for inventory changes, logical event deletion to retain booking history, an operator-provisioned admin role, INR prices in integer paise, and a strict before-start eligibility rule. Core customer and admin flows use HTML controls and will work without WebGL.

## Resolved dependencies

| Tool or library                  | Version            |
| -------------------------------- | ------------------ |
| TypeScript                       | 5.9.3              |
| Express                          | 5.3.0              |
| React and React DOM              | 19.3.1             |
| Vite and React plugin            | 8.4.2 and 5.2.0    |
| Tailwind CSS and Vite plugin     | 4.3.5              |
| Vitest and V8 coverage provider  | 4.1.12             |
| Supertest                        | 7.3.2              |
| Testcontainers PostgreSQL module | 11.14.0            |
| PostgreSQL driver                | 8.23.1             |
| ESLint and typescript-eslint     | 10.16.0 and 8.75.0 |
| Prettier                         | 3.10.2             |

The lockfile includes Linux and Windows tooling for the supported platforms. npm reported deprecations for `glob@10.5.0` and `uuid@10.0.0` through Testcontainers, and pending lifecycle-script notices for `protobufjs` and `ssh2`.

## Commands and observed outcomes

| Command or check                                                    | Exit | Result                                                                                                                                                                                             |
| ------------------------------------------------------------------- | ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm install --ignore-scripts --no-audit --no-fund`                 | 0    | Network-enabled install created the lockfile. The default sandbox attempt returned 1 with registry `EACCES`.                                                                                       |
| `npm install --offline --ignore-scripts --no-audit --no-fund`       | 0    | Aligned Vite after the initial type check exposed two incompatible majors.                                                                                                                         |
| `npm ci --offline --no-audit --no-fund`                             | 0    | Clean install from the lockfile using a temporary npm cache populated during installation.                                                                                                         |
| `npm run format:check`                                              | 0    | Prettier passed.                                                                                                                                                                                   |
| `npm run lint`                                                      | 0    | ESLint passed.                                                                                                                                                                                     |
| `npm run typecheck`                                                 | 0    | Tooling and all three workspaces passed strict type checking after Vite alignment.                                                                                                                 |
| `npm test`                                                          | 0    | One Supertest health check passed.                                                                                                                                                                 |
| `npm run test:coverage`                                             | 0    | One test passed. The measured health app module covered 6 of 6 lines and 2 of 2 functions.                                                                                                         |
| `npm run build`                                                     | 0    | API and web production builds passed.                                                                                                                                                              |
| Local startup and proxy smoke check                                 | 0    | Compiled and TypeScript API processes returned HTTP 200. Vite served the HTML entry and proxied the health endpoint.                                                                               |
| `npm run test:db` with a development URL                            | 1    | Expected rejection before connection. The runner requires a loopback `evenity_test` database and role.                                                                                             |
| Initial Testcontainers run                                          | 1    | The initial setup had no reachable container runtime.                                                                                                                                              |
| `docker compose --profile test up -d --wait postgres postgres-test` | 0    | Both services became healthy. Their rendered configuration matched the two local database URLs.                                                                                                    |
| Live PostgreSQL connectivity and isolation checks                   | 0    | Both roles authenticated to their own databases in read-only transactions. Cross-service logins were rejected. The ports bind to loopback, and the development volume and test tmpfs are separate. |
| `npm run test:db` against Compose                                   | 0    | One PostgreSQL integration test passed against the local `evenity_test` service.                                                                                                                   |
| Vitest database suite using Testcontainers                          | 0    | The same integration test passed in a separate, temporary PostgreSQL container with `TEST_DATABASE_URL` unset.                                                                                     |
| Compose, workflow and lockfile inspection                           | 0    | YAML parsed. Verified separate roles, loopback ports, storage, TCP health checks, CI steps and engine compatibility.                                                                               |
| Requirements, routes and ADR consistency check                      | 0    | All 54 IDs map to the matrix. All 11 assessment routes and eight decisions are present.                                                                                                            |
| PowerShell exporter with synthetic history                          | 0    | Verified scoped and explicit matching, dry run, hash-preserving copy, duplicate avoidance and expected errors for deferred, truncated, conflicting and missing records.                            |
| PowerShell exporter with live `-CheckOnly`                          | 1    | After correcting profile discovery, four project rollouts matched. Two were ready, one was active and deferred, and one could not be opened for a stable copy.                                     |

The health run produced JUnit and coverage outputs in `reports/test-results/` and `reports/coverage/`. The database runs produced `database-compose.xml` and `database-testcontainers.xml` in `reports/test-results/`. This report records local verification before publication.

## Git, security and history

A first `git init` created metadata owned by the sandbox account. Reinitializing the verified empty metadata under the Windows user corrected ownership. The foundation builds on the existing GitHub `main` starter commit and retains its MIT license. The pre-existing empty `0.26.0` is outside the foundation commit.

The ignored `.env` contains separate generated passwords and matching URLs for the two local PostgreSQL roles. Git's ignore check passed. The credential-pattern scan found no matches. An exact scan found neither local password in the Git candidates or four readable Evenity Codex rollouts, including the active session. The database values in the example and CI are local placeholders or ephemeral CI values. The automatic approval reviewer rejected the optional `npm audit` command before launch because it sends the unpublished dependency names and exact resolved versions to the npm registry.

The live history check copied no transcripts. After closing the relevant Codex sessions, run the exporter and reconcile the results. The developer provides any original ChatGPT histories or permitted public share links, reviews the transcripts for permitted redactions and completes the personal reflection in the README.

## Foundation commit message

```text
chore: establish Evenity project foundation and assessment compliance

Use OpenAI Codex to map the Incubyte assessment, design the modular
monolith and PostgreSQL transactions, and scaffold the workspaces,
quality checks, CI pipeline and native Codex history exporter. Verify
both local PostgreSQL services and the Compose and Testcontainers tests.


Co-authored-by: Codex <199175422+chatgpt-codex-connector[bot]@users.noreply.github.com>
```

## First product test

In Phase 2, submit valid customer data to `POST /api/auth/register` and expect HTTP `201`. Confirm the current `404` response causes the test to fail for the intended reason and commit the RED test before adding registration.
