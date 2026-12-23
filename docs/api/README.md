# API documentation

Project specific documentation for the NestJS API belongs in this folder.
Keep it focused on the API; repository-wide setup and commands are in the
[root README](../../README.md).

## App overview

The API is a NestJS and TypeScript app in [`apps/api/`](../../apps/api/). Its
bootstrap code is [`src/main.ts`](../../apps/api/src/main.ts), which applies
the global `/api` route prefix and listens on port `3000` by default. The
current `GET /api` route returns a greeting. The web app's Vite server proxies
`/api` requests to this service during development.

Swagger is available at `/swagger` only when the API runs with
`NODE_ENV=development`. It is not registered in test or production
environments.

The API connects to the development PostgreSQL service at hostname `db` using
`DATABASE_URL`; the connection details and container setup are described in
[DEVCONTAINER.md](../../DEVCONTAINER.md). Prisma models, migrations, and
development seeders live under [`apps/api/prisma/`](../../apps/api/prisma/).

## Common commands

Run these from the repository root:

```bash
bun run --cwd apps/api dev
bun run --cwd apps/api build
bun run --cwd apps/api test
bun run --cwd apps/api test:api
bun run --cwd apps/api lint
```

The generated NestJS starter README is at
[`apps/api/README.md`](../../apps/api/README.md). The root README is the source
for shared development instructions.

## API integration tests

`bun run --cwd apps/api test:api` runs files named `*.api-spec.ts` to test API
endpoints and their integration with services and the database. Database tests
require PostgreSQL with the committed migrations applied and `DATABASE_URL`
configured in the development environment. Run these commands from the
repository root:

```bash
bun run --cwd apps/api db:deploy
bun run --cwd apps/api test:api
```

Database tests should create and clean up their own fixtures so they can run
independently of development seed data. The backend CI job provisions
PostgreSQL and applies migrations before running the API integration suite.

## Guides

- [Authorization](authorization.md): current-principal resolution, role policies,
  applicant ownership, municipality scoping, and onboarding integration.

- [Modules](modules.md): feature structure, dependency injection,
  repositories, Prisma, and migrations.
- [Seeders](seeders.md): repeatable development data and seeder registration.
- [First administrator bootstrap](administrator-bootstrap.md): create the
  initial local administrator without a committed default credential.
- [Signicat sandbox](signicat.md): configure and validate the server-side OIDC
  client used for MitID applicant authentication.
- [Keycloak municipal SSO](keycloak.md): configure the backend-owned OIDC flow
  and link fictional municipal employees to pre-provisioned case workers.
- [Areas](../features/areas.md): the areas endpoints and their rules.
- [Contact persons](../features/contact-persons.md): the contact persons
  endpoints and their rules.
- [Feedback](../features/feedback.md): the feedback endpoints, their rules, and
  a change to the `Feedback` table that everyone must migrate.
- [Application review](../features/application-review.md): approving
  and rejecting submitted applications (UC-008).
- [Placeholders](../features/placeholders.md): what the areas depend on
  and how to merge them with the other features.
