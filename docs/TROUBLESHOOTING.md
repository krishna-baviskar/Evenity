# Troubleshooting

- **A deep link returns HTML from an API call.** Check that `/api/*` reaches the Express service before the SPA rewrite.
- **Database tests reject the connection.** Verify a loopback hostname, the `evenity_test` database and the matching test role. Omit the URL to use Testcontainers with an accessible container runtime.
- **Google sign-in is missing.** Check the public client ID at web build time, the API audience, allowed browser origin and challenge endpoint.
- **A booking conflicts after seat selection.** Refresh availability and review the current selection before resubmitting.
- **A venue cannot render.** Use the Classic presentation and run the separate WebGL checks on a supported browser.

## Implementation

- [system.ts](../tests/e2e/system.ts)
- [test-postgres.ts](../apps/api/tests/test-postgres.ts)
- [GOOGLE-AUTH.md](../docs/GOOGLE-AUTH.md)
- [vercel.json](../vercel.json)

[Documentation index](README.md)
