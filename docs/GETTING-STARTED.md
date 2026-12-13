# Run Evenity locally

Use Node.js 24 or 26, npm 11 and PostgreSQL 18. From the root, install with `npm ci --no-audit` and generate Prisma Client with `npm run db:generate`. Set up a local signing key, database and migrations following the [step-by-step setup](../README.md#local-setup). Start the API and Vite in separate terminals. Open the Vite server on port 5173 and check Express at `/api/health` on port 3000. Development and test credentials belong to different databases.

## Implementation

- [docker-compose.yml](../docker-compose.yml)
- [package.json](../package.json)
- [vite.config.ts](../apps/web/vite.config.ts)

[Documentation index](README.md)
