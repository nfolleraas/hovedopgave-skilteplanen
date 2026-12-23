# API seeders

This guide describes how to add repeatable development data for the NestJS
API. For feature structure, repositories, Prisma models, and migrations, see
[API modules](modules.md).

Seeders belong in [`apps/api/prisma/seeders/`](../../apps/api/prisma/seeders/).
Each logical dataset gets its own file. The top-level
[`prisma/seed.ts`](../../apps/api/prisma/seed.ts) is only the entry point: it
creates Prisma, calls the seeder functions in dependency order, and disconnects
from the database.

```text
apps/api/prisma/
├── seed.ts
└── seeders/
    ├── <feature>.seeder.ts
    └── <another-feature>.seeder.ts
```

## Create a feature seeder

Use a named function that accepts the generated `PrismaClient`. Keep the data
for one logical feature in this file and use `upsert` (or another deliberate
idempotent strategy) so running the seed command repeatedly does not create
duplicates:

```ts
import type { PrismaClient } from '../../src/generated/prisma/client.js';

const seedKey = 'example-key';

export async function seedModuleName(prisma: PrismaClient) {
  return prisma.moduleName.upsert({
    where: { key: seedKey },
    update: {},
    create: {
      key: seedKey,
      label: 'Example label',
      enabled: true,
    },
  });
}
```

The value used in `where` must identify the same record on every run. Prefer a
stable unique key from the Prisma model rather than a generated UUID. If the
seeded record depends on another record, call the other seeder first or create
the related data in the same nested Prisma operation.

## Register the seeder in `seed.ts`

Import each seeder explicitly and call it in the order required by foreign-key
dependencies:

```ts
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { seedModuleName } from './seeders/module-name.seeder.js';

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('DATABASE_URL must be set to seed the database.');
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

export async function seed() {
  const moduleName = await seedModuleName(prisma);

  console.log('Seeded module:', moduleName.key);
}

try {
  await seed();
} finally {
  await prisma.$disconnect();
}
```

Do not instantiate a second `PrismaClient` inside an individual seeder. The
shared client from `seed.ts` ensures all seeders use the same connection and
that the entry point controls cleanup.

## Run seeders

Run the seed script from the repository root with `apps/api` as its working
directory:

```bash
bun run --cwd apps/api db:seed
```

The `db:reset` command also runs seeders after rebuilding the development
database, but it destroys local data. See [API modules](modules.md#prisma-scripts)
for the complete Prisma command reference.

## Demo administrator

Development seeding creates a local administrator for password login:

| E-mail             | Password   |
| ------------------ | ---------- |
| admin@example.test | `password` |

Run `bun run --cwd apps/api db:seed` to create the account in an existing
local database. `db:reset` explicitly runs seeding after Prisma 7 resets the
database, so the demo account is restored after each reset.

The password is hashed using the API's Argon2id password service. Repeated
seeding preserves an existing account with this e-mail, including its password.
The administrator seeder runs first and throws when `NODE_ENV=production`,
before any development seed data is written. Do not run development seeders
against a production database; use the [administrator bootstrap](administrator-bootstrap.md)
for its first administrator.

## Applicant login test data

The applicant seeder creates an active private applicant and an active business
applicant so existing-account login can be tested. The seeder uses these fixed
identities.

| Applicant | Name                          | Lookup identity                                   |
| --------- | ----------------------------- | ------------------------------------------------- |
| Private   | Philip Poulsen (testansøger)  | `mitIdKey = 0f14d45d-cbec-49a4-b666-7805cc4a7cb5` |
| Business  | Testorganisation nr. 99674321 | `cvrNumber = 99674321`                            |

Run `bun run --cwd apps/api db:seed` to seed both applicants.

The private UUID must match the verified `mitid_uuid` exactly, and the business
CVR must match the verified `mitid_organisation_cvr`. The employee UUID is not
the business account's identity key; business applicants have `mitIdKey = null`.
The private applicant has `cvrNumber = null`.

The seeder upserts by the login identity and activates matching applicants.
Repeated runs preserve applicant UUIDs and existing profile details.

Seeding creates Skilteplanen database records only. Configure Signicat and its
sandbox test users as described in [Signicat setup](signicat.md). Start private
login at `/api/auth/mitid/private/start` and business login at
`/api/auth/mitid/business/start`. With matching verified provider claims, the
callback issues an applicant session. `/api/auth/me` then returns that
applicant's UUID and `actor: APPLICANT`. Applicants use the normal MitID
login; there is no development identity override or local email/password
login for applicants.

## Application and caseworker test data

On a fresh database, the same seed command creates 20 road-use applications
for the private applicant and 10 for the business applicant. Each account has
cases in all five statuses in Odense and Aarhus. The applications use the
same applicant IDs returned by the normal login flow.

Submitted demo cases are assigned to the [seeded Keycloak caseworkers](keycloak.md)
in their own municipality. Those caseworkers can sign in through the standard
municipality login and see only cases in their own municipality, regardless of
which caseworker is assigned. There is no separate “Mine” filter for
caseworkers. Drafts remain unassigned. Reseeding keeps previously seeded
Odense cases in Odense.

Demo sign plans are metadata only. They appear in document lists without a
preview or download, and seeding does not upload files to object storage.
Rerun the seed command to update existing demo sign plans.
