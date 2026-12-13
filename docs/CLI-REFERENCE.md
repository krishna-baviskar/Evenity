# Root command reference

Run these commands from the repository root. Arguments after a second `--` pass through npm. Catalogue imports, migrations and administrator provisioning write data. Consult the [catalogue runbook](CATALOGUE-IMPORT.md) before choosing a target.

- `npm run dev:api` runs `npm run dev --workspace @evenity/api`.
- `npm run dev:web` runs `npm run dev --workspace @evenity/web`.
- `npm run db:generate` runs `npm run db:generate --workspace @evenity/api`.
- `npm run db:migrate` runs `npm run db:migrate --workspace @evenity/api`.
- `npm run admin:provision` runs `npm run admin:provision --workspace @evenity/api --`.
- `npm run bookings:audit` runs `npm run bookings:audit --silent --workspace @evenity/api`.
- `npm run catalogue:check` runs `npm run catalogue:check --workspace @evenity/api --`.
- `npm run catalogue:dry-run` runs `npm run catalogue:dry-run --workspace @evenity/api --`.
- `npm run catalogue:import` runs `npm run catalogue:import --workspace @evenity/api --`.
- `npm run catalogue:sync` runs `npm run catalogue:sync --workspace @evenity/api --`.
- `npm run catalogue:verify` runs `npm run catalogue:verify --workspace @evenity/api --`.
- `npm run build` runs `npm run build --workspaces --if-present`.
- `npm run typecheck` runs `tsc -p tsconfig.tools.json && npm run typecheck --workspaces`.
- `npm run lint` runs `eslint .`.
- `npm run format` runs `prettier --write .`.
- `npm run format:check` runs `prettier --check .`.
- `npm run test` runs `vitest run`.
- `npm run test:coverage` runs `node --env-file-if-exists=.env ./node_modules/vitest/vitest.mjs run --config vitest.coverage.config.ts --coverage`.
- `npm run test:db` runs `node --env-file-if-exists=.env ./node_modules/vitest/vitest.mjs run --config vitest.db.config.ts`.
- `npm run test:e2e` runs `node --env-file-if-exists=.env ./node_modules/playwright/cli.js test`.
- `npm run test:e2e:webgl` runs `node --env-file-if-exists=.env ./node_modules/playwright/cli.js test --config playwright.webgl.config.ts`.

## Implementation

- [package.json](../package.json)

[Documentation index](README.md)
