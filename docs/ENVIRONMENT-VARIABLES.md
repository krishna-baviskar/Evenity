# Environment configuration

Server-only settings belong to the API environment. Values prefixed with `VITE_` are available to the browser build. Never place signing keys or database credentials in a Vite variable.

| Environment variable   | Purpose                                                                            |
| ---------------------- | ---------------------------------------------------------------------------------- |
| `DATABASE_URL`         | PostgreSQL connection used by the API, migrations and operator command             |
| `TEST_DATABASE_URL`    | Loopback PostgreSQL test database and role. Omit to use Testcontainers.            |
| `JWT_SECRET`           | Required server-only key containing at least 32 random bytes in unpadded base64url |
| `JWT_ISSUER`           | Token issuer. Defaults to `evenity`.                                               |
| `JWT_AUDIENCE`         | Token audience. Defaults to `evenity-api`.                                         |
| `JWT_LIFETIME_SECONDS` | Integer from 60 to 3600. Defaults to 900 seconds.                                  |
| `CORS_ALLOWED_ORIGIN`  | Optional exact HTTP or HTTPS browser origin for separate-origin hosting            |
| `VITE_API_BASE_URL`    | Public API base for the Vite build, including `/api`. Defaults to `/api`.          |

- `API_PORT` selects the local Express port.
- `POSTGRES_DEV_PASSWORD` and `POSTGRES_TEST_PASSWORD` initialize separate local services.
- `GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID` configure verification and the browser control respectively.
- `EVENITY_ADMIN_PASSWORD` is consumed by the administrator provisioning command.
- `TMDB_API_TOKEN` or `TMDB_ACCESS_TOKEN` authorizes metadata access.
- `VITE_PRIVACY_CONTACT_EMAIL` supplies the public policy contact.

## Implementation

- [.env.example](../.env.example)
- [server.ts](../apps/api/src/server.ts)
- [google-gsi.ts](../apps/web/src/auth/google-gsi.ts)

[Documentation index](README.md)
