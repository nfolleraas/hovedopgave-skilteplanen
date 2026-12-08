# Code review against origin/Staging

Reviewed `4c7c4f7` against merge base `b47b0f0` with `origin/Staging`, covering 232 changed paths. Findings exclude later commits.

1. **[P1] Stage the applicant identity constraint for existing data** — [migration.sql:18](apps/api/prisma/migrations/20261116130000_authentication_identity_constraints/migration.sql#L18)
   - **Problem** — The new constraint rejects existing private applicants without `mitIdKey`. Both the base branch’s registration mapper and development seeder create such records, so upgrading a populated database fails.
   - **Convention** — [Coding conventions — Offensive programming](docs/technical/coding-convention.md#offensive-programming): check preconditions before writes and side effects.
   - **Required change** — Stage the constraint and verified identity migration so existing applicants can be retained before the constraint is validated.

2. **[P1] Preserve migration history and support upgrades** — [migration.sql:2](apps/api/prisma/migrations/20261116175818/migration.sql#L2)
   - **Problem** — This migration drops an index already removed by the base branch. The branch also rewrites `20261123120000` and `20261123140000`, then adds `municipalityId` again in `20261202000000`. An existing database can fail on the missing index or duplicate column.
   - **Convention** — [API modules — Migrations](docs/api/modules.md#migrations): “Never edit an already-applied migration to change its meaning.”
   - **Required change** — Restore the historical migrations and express the authentication changes as forward migrations compatible with the existing schema.

3. **[P2] Update existing API fixtures for the new schema** — [case-worker.prisma:5](apps/api/prisma/domain/case-worker.prisma#L5)
   - **Problem** — The case-worker and municipality API fixtures still supply the removed `passwordHash` field. The applicant profile fixture omits the newly required private identity. All three fail before exercising their endpoints.
   - **Convention** — [Coding conventions — Testing](docs/technical/coding-convention.md#testing): tests should cover behavior at the layer where it is implemented.
   - **Required change** — Remove `passwordHash` from `case-workers.api-spec.ts:68` and `municipalities.api-spec.ts:150`; provide a valid identity in `applicants.api-spec.ts:65`.

4. **[P2] Authenticate existing endpoint tests after enabling the guards** — [areas.controller.ts:33](apps/api/src/modules/areas/areas.controller.ts#L33)
   - **Problem** — All five area API tests now receive `401` instead of reaching their intended validation and persistence behavior. The profile API test also sends its protected requests without a session.
   - **Convention** — [Coding conventions — Testing](docs/technical/coding-convention.md#testing): verify behavior at the application boundary.
   - **Required change** — Add authenticated request fixtures to `areas.api-spec.ts:32` and `applicants.api-spec.ts:83`, while keeping explicit unauthenticated rejection cases.

5. **[P2] Test the new registration rejection invariants** — [applicants.service.ts:151](apps/api/src/modules/applicants/applicants.service.ts#L151)
   - **Problem** — The service introduces missing-registration, applicant-type, CVR, and private-identity checks, but the service tests supply valid registrations throughout. They do not establish that these failures prevent applicant writes.
   - **Convention** — [Coding conventions — Offensive programming](docs/technical/coding-convention.md#offensive-programming): test that new invariant violations fail visibly before side effects.
   - **Required change** — Add rejection cases and assert that applicant creation is not called.

6. **[P2] Preserve provider failure causes** — [mitid.service.ts:91](apps/api/src/modules/security/mitid/mitid.service.ts#L91)
   - **Problem** — Catch blocks discard the original failure when translating provider errors. This removes the diagnostic distinction between invalid tokens, network failures, and configuration defects.
   - **Convention** — [Coding conventions — Errors and early validation](docs/technical/coding-convention.md#errors-and-early-validation): preserve useful context when translating errors.
   - **Required change** — Retain the cause while keeping public messages generic. Affected locations: `mitid.service.ts:91,254`, `signicat.provider.ts:294`, `municipality.service.ts:55,96`, and `keycloak.provider.ts:292`.

7. **[P2] Remove raw identity-provider response logging** — [signicat.provider.ts:96](apps/api/src/modules/security/mitid/signicat.provider.ts#L96)
   - **Problem** — The token-response log spreads every field except two redacted tokens, potentially including other credentials. The log at line 185 records the complete UserInfo identity claims.
   - **Convention** — [Coding conventions — Errors and early validation](docs/technical/coding-convention.md#errors-and-early-validation): do not expose sensitive details.
   - **Required change** — Remove both raw-response logs or replace them with a small allowlist of non-sensitive diagnostic fields.

8. **[P2] Let malformed persisted password hashes fail visibly** — [password.service.ts:32](apps/api/src/modules/security/password/password.service.ts#L32)
   - **Problem** — Every Argon2 exception becomes `false`. A corrupt stored hash or internal verification failure therefore looks like an ordinary incorrect password.
   - **Convention** — [Coding conventions — Offensive programming](docs/technical/coding-convention.md#offensive-programming): distinguish expected failures from broken internal contracts.
   - **Required change** — Return `false` for a password mismatch; propagate unexpected verification failures with context. Update the malformed-hash test accordingly.

9. **[P2] Use a valid Prisma municipality creation shape** — [authenticated-applicant.ts:18](apps/api/test/fixtures/authenticated-applicant.ts#L18)
   - **Problem** — The fixture combines an explicit auto-generated `id` with nested address creation. The generated checked create input rejects `id`, preventing three API suites from starting.
   - **Convention** — [Coding conventions — Testing](docs/technical/coding-convention.md#testing).
   - **Required change** — Let Prisma allocate the ID and return `municipality.id`, or create the address separately and use the supported unchecked input.

10. **[P2] Give each authenticated applicant fixture a unique email** — [authenticated-applicant.ts:39](apps/api/test/fixtures/authenticated-applicant.ts#L39)
    - **Problem** — Multiple suites use this fixture concurrently, but every applicant receives `test@example.com`, despite `Applicant.email` being unique. Fixing the earlier municipality failure exposes cross-suite uniqueness failures.
    - **Convention** — [Coding conventions — Testing](docs/technical/coding-convention.md#testing): tests must exercise their intended behavior reliably.
    - **Required change** — Derive the applicant email from the fixture’s existing random UUID.

11. **[P2] Keep the database transaction suite executable** — [vitest.config.api.ts:9](apps/api/vitest.config.api.ts#L9)
    - **Problem** — Removing `test/**/*.e2e-spec.ts` from discovery leaves the updated `road-permit.database.e2e-spec.ts` outside both API test configurations. Its transaction and rollback checks no longer run.
    - **Convention** — [Coding conventions — Testing](docs/technical/coding-convention.md#testing): backend API tests use `*.api-spec.ts` beside their feature.
    - **Required change** — Move and rename the retained suite to the documented API-test structure, or retain explicit discovery until that migration is complete.

12. **[P2] Validate municipality responses before storing them in UI state** — [municipality-login.tsx:35](apps/web/src/pages/login-page/components/municipality-login.tsx#L35)
    - **Problem** — `get<Municipality[]>` supplies a compile-time assertion without runtime validation. A malformed response can reach `Autocomplete` and fail during rendering instead of entering the existing load-error state.
    - **Convention** — [Coding conventions — Errors and early validation](docs/technical/coding-convention.md#errors-and-early-validation): externally received values require runtime validation.
    - **Required change** — Validate the array and each municipality’s ID and name before calling `setMunicipalities`.

13. **[P3] Apply Biome formatting to the new skill** — [SKILL.md:1](.agents/skills/resolve-merge-conflicts/SKILL.md#L1)
    - **Problem** — The reviewed snapshot fails `bun run check` on this file’s front matter and table formatting.
    - **Convention** — [Coding conventions — TypeScript syntax and formatting](docs/technical/coding-convention.md#typescript-syntax-and-formatting): Biome is the formatting source of truth.
    - **Required change** — Apply the reported formatting. **Already addressed by later commit `8eb481e`, outside the reviewed snapshot.**

14. **[P3] Complete the required JSDoc** — [keycloak.config.ts:77](apps/api/src/config/keycloak.config.ts#L77)
    - **Problem** — New functions, methods, constructors, and callbacks lack summaries, parameter documentation, or return documentation.
    - **Convention** — [Coding conventions — Comments and documentation](docs/technical/coding-convention.md#comments-and-documentation), together with the repository requirement for multiline JSDoc and explicit parameter/return tags.
    - **Required change** — Complete the documentation at these locations. Paths below are relative to the repository root; existing omissions were excluded.

    | File | Lines |
    |---|---|
    | `apps/api/src/config/keycloak.config.spec.ts` | 15, 16, 20, 35, 36, 44, 52, 53, 59 |
    | `apps/api/src/config/keycloak.config.ts` | 77, 82, 100, 113, 120, 131 |
    | `apps/api/src/config/signicat.config.spec.ts` | 13, 14, 29, 33, 34, 41, 42, 50, 51, 60, 71, 72, 82, 83, 91 |
    | `apps/api/src/config/signicat.config.ts` | 192 |
    | `apps/api/src/config/swagger.config.spec.ts` | 5, 8, 12, 17, 29 |
    | `apps/api/src/config/swagger.config.ts` | 9 |
    | `apps/api/src/modules/contact-persons/contact-persons.service.ts` | 43 |
    | `apps/api/src/modules/security/admin/admin-login-rate-limiter.service.ts` | 19, 30, 46 |
    | `apps/api/src/modules/security/auth-cookie.utils.ts` | 54 |
    | `apps/api/src/modules/security/auth.controller.ts` | 48, 64, 80, 113 |
    | `apps/api/src/modules/security/auth.service.ts` | 36 |
    | `apps/api/src/modules/security/browser-login.utils.ts` | 15 |
    | `apps/api/src/modules/security/jwt/jwt.service.ts` | 340 |
    | `apps/api/src/modules/security/mitid/auth-transaction.repository.ts` | 52 |
    | `apps/api/src/modules/security/mitid/mitid.controller.ts` | 57, 82, 106 |
    | `apps/api/src/modules/security/municipality/keycloak.provider.ts` | 26, 429 |
    | `apps/api/src/modules/security/municipality/municipality-audit.repository.ts` | 7, 9 |
    | `apps/api/src/modules/security/municipality/municipality-auth-transaction.repository.ts` | 15, 17, 33, 37 |
    | `apps/api/src/modules/security/municipality/municipality-auth-transaction.service.ts` | 12 |
    | `apps/api/src/modules/security/municipality/municipality-case-worker.repository.ts` | 7, 9 |
    | `apps/api/src/modules/security/municipality/municipality.controller.ts` | 24, 51, 75 |
    | `apps/api/src/modules/security/municipality/municipality.service.ts` | 26 |
    | `apps/api/src/modules/security/refresh-token/refresh-token.repository.ts` | 28, 52, 168, 169, 207, 272 |
    | `apps/api/src/modules/security/refresh-token/refresh-token.service.ts` | 95 |
    | `apps/api/src/scripts/bootstrap-administrator.ts` | 49 |
    | `apps/web/src/components/layout/navbar/navbar.tsx` | 43 |
    | `apps/web/src/hooks/use-auth.ts` | 16, 30, 47 |
    | `apps/web/src/pages/login-page/components/admin-login.tsx` | 87 |
    | `apps/web/src/pages/login-page/components/mitid-login.tsx` | 72 |
    | `apps/web/src/pages/login-page/components/municipality-login.tsx` | 23, 48, 78, 83, 88, 109, 115 |
    | `apps/web/src/pages/login-page/index.tsx` | 45, 49, 52, 131, 147, 158 |
    | `apps/web/src/utils/login-result.ts` | 23, 25, 66 |
    | `apps/web/tests/navigation/login-result.spec.ts` | 36, 39, 56, 83, 84, 101, 123, 126, 129, 147 |
    | `apps/web/tests/navigation/municipality-login.spec.ts` | 9, 10, 19, 112, 132 |
    | `apps/web/tests/navigation/navigation.spec.ts` | 9 |
    | `apps/web/tests/navigation/session.spec.ts` | 15, 48, 73, 90, 101, 113, 134, 139, 167, 174, 177 |

15. **[P3] Use async/await for audit writes** — [admin.repository.ts:32](apps/api/src/modules/security/admin/admin.repository.ts#L32)
    - **Problem** — Three new methods use `.then(() => undefined)` for asynchronous control flow.
    - **Convention** — [Coding conventions — TypeScript syntax and formatting](docs/technical/coding-convention.md#typescript-syntax-and-formatting): use `async`/`await`.
    - **Required change** — Make `admin.repository.ts:32,57` and `mitid-audit.repository.ts:24` async and await their writes. This also removes the undocumented `.then` callbacks.

16. **[P3] Share the return-path validation rule** — [mitid.service.ts:268](apps/api/src/modules/security/mitid/mitid.service.ts#L268)
    - **Problem** — The same return-path security rule is independently implemented in `municipality.service.ts:151`, allowing future corrections to diverge.
    - **Convention** — [Coding conventions — Reuse and simplicity](docs/technical/coding-convention.md#reuse-and-simplicity): avoid repeating business rules.
    - **Required change** — Use one API-local validator for both login flows.

17. **[P3] Declare explicit public return types** — [municipality-case-worker.repository.ts:9](apps/api/src/modules/security/municipality/municipality-case-worker.repository.ts#L9)
    - **Problem** — New public functions expose inferred return contracts.
    - **Convention** — [Coding conventions — TypeScript syntax and formatting](docs/technical/coding-convention.md#typescript-syntax-and-formatting): type public inputs and outputs.
    - **Required change** — Add explicit return types to `findLinkedIdentity`, `test/fixtures/authenticated-applicant.ts:11`, and `test/fixtures/authorization.ts:9`.

18. **[P3] Put the new browser tests in the documented directory** — [login-result.spec.ts:1](apps/web/tests/navigation/login-result.spec.ts#L1)
    - **Problem** — The three new Playwright files sit directly under `tests/navigation/`.
    - **Convention** — [Coding conventions — Testing](docs/technical/coding-convention.md#testing): frontend browser flows belong in `tests/<domain>/e2e/`.
    - **Required change** — Move `login-result.spec.ts`, `municipality-login.spec.ts`, and `session.spec.ts` into `tests/navigation/e2e/`.

Validation: API unit tests **688 passed**; frontend unit tests **256 passed**. API endpoint tests had **8 failed tests and 3 fixture-setup failures**, with **26 authorization tests skipped**. Live identity-provider flows and browser accessibility were not runtime-verified. I made no source edits during the review.
