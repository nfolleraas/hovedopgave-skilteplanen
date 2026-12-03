# Run the project

This guide covers the normal development workflow for the web app and API.
Detailed API feature, Prisma, and seeder guidance is kept in the [API
documentation](../api/README.md).

## Start the web app and API

The normal development workflow starts both applications together. Run this
from the repository root:

```bash
bun run dev
```

The root `dev` script starts each workspace's `dev` script. The web app runs
through Vite and the API runs through NestJS in watch mode.

You can also start both applications through VS Code:

1. Open the Command Palette with `Ctrl+Shift+P`.
2. Choose **Tasks: Run Task**.
3. Select **Dev: web + API**.

That task starts **Web: dev** and **API: dev** in parallel. The task name and
its commands are defined in [`.vscode/tasks.json`](../../.vscode/tasks.json).

During development, open the forwarded web port from VS Code's **Ports** panel.
The Vite development server proxies `/api` requests to the API, so the browser
can use the web app's origin while the API runs separately.

## Start one application

Run these commands from the repository root when only one application is
needed:

```bash
bun run --cwd apps/web dev
bun run --cwd apps/api dev
```

The API-only command generates Prisma Client before starting NestJS watch mode.
The web-only command starts the Vite development server.

## Build and validate

Run all commands from the repository root. Use `bun run` for root scripts and
`bun run --cwd` for scripts belonging to one application:

```bash
bun run --cwd apps/web build
bun run --cwd apps/api build
bun run --cwd apps/api test
bun run --cwd apps/api test:api
bun run --cwd apps/web test:e2e
bun run check
```

The API build generates Prisma Client before compiling NestJS. It does not
create or apply database migrations.

### Manuel test af opdateringsloggen for UC-024

Start API'et fra repoets rod med en eksisterende demosuperbruger fra den
kommune, du vil opdatere. Loggens mock-medarbejdernummer sættes separat:

```bash
CASE_WORKER_DEMO_EMPLOYEE_NUMBER=DEMO001 MUNICIPALITY_DEMO_EMPLOYEE_NUMBER=DEMO001 bun run --cwd apps/api dev
```

Gem en ændring på sagsbehandlerens kommuneformular, og se opdateringshændelsen
i API-terminalen. Hændelsen viser `employeeNumber: 'DEMO001'` og
`employeeNumberSource: 'mock'` sammen med tidspunktet og de ændrede felter.
Ved `NODE_ENV=production` ignorerer API'et demoindstillingen.

### Sagsbehandlernes HTTP-ruter i udvikling

Start API'et med medarbejdernummeret på en eksisterende superbruger i
udviklingsdatabasen. API'et henter superbrugerens kommune fra databasen.

```bash
NODE_ENV=development CASE_WORKER_DEMO_EMPLOYEE_NUMBER=DEMO001 bun run --cwd apps/api dev
```

Brug `GET /api/case-workers` til at hente kommunens sagsbehandlere og
`GET /api/case-workers/:employeeNumber` til at hente én sagsbehandler.

Brug `POST /api/case-workers` til oprettelse og
`PATCH /api/case-workers/:employeeNumber` eller
`DELETE /api/case-workers/:employeeNumber` til opdatering eller sletning.
Udskift `DEMO001` med superbrugerens medarbejdernummer. Ruterne svarer
med HTTP 503 uden den konfigurerede udviklingsidentitet. Demoidentiteten
kan kun bruges ved `NODE_ENV=development` eller `NODE_ENV=test`.
Brug `localhost` eller `127.0.0.1` til demoen. API'et kræver både en
loopback-forbindelse og et lokalt værtsnavn for sagsbehandlerruterne og
kommunevisning og -redigering. Brug en lokal portvideresendelse, hvis appen
kører i en container, og eksponér ikke demoflowet via en offentlig proxy.


### Test af kommune og sagsbehandlere

Playwright tester kommuneopdatering og sagsbehandlerflows med mockede API-svar.
API-integrationstestene opretter deres egne fixtures i PostgreSQL.

## Prisma commands

Run Prisma scripts from the repository root with the API as the working
directory. Prisma configuration paths such as `prisma`, `prisma/migrations`,
and `prisma/seed.ts` are then resolved relative to `apps/api`:

```bash
bun run --cwd apps/api db:format
bun run --cwd apps/api db:generate
bun run --cwd apps/api db:migrate
bun run --cwd apps/api db:seed
```

The seed command prints the caseworker page URL for the demo municipality.
With `bun run dev` running, open that URL and select **Opdater kommuneoplysninger**.
If Vite reports a different port, use that port in the URL. Running the seed
again preserves edits made to the demo municipality.

Use `db:deploy` for applying already-committed migrations in deployment or CI
environments. Use `db:reset` only when intentionally rebuilding the local
development database, because it destroys local database data.

See [API modules](../api/modules.md) for the complete Prisma script reference
and migration guidance. See [API seeders](../api/seeders.md) for seeder
structure and registration.

## Database and environment

The development container provides PostgreSQL and the API receives its
connection string through `DATABASE_URL`. Start or rebuild the development
container before running database-dependent commands if the database service is
not available.

For container setup, ports, environment variables, and database connection
details, see [DEVCONTAINER.md](../../DEVCONTAINER.md).
