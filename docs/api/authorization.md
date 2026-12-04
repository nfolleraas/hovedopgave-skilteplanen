# API authorization

The global guards run JWT authentication followed by current-principal and
role authorization. Public endpoints bypass both guards. An access token alone
does not grant permission to an API operation: protected controllers or methods
must declare `@RequireRoles(...)`, or use the existing shared authentication
metadata for session endpoints. Missing policies return `403`.

## Current permissions

The authorization repository reloads the principal from PostgreSQL on each
protected access-token request. Inactive applicants and deleted principals
receive `401`, even if their JWT has not expired. Case-worker municipality and
`isSuperUser` come from the current database record.

`RequireRoles({ actors: ['ADMINISTRATOR'] })` restricts an operation to current
administrators. `RequireRoles({ actors: ['CASE_WORKER'], municipalSuperuser:
true })` additionally requires the current `isSuperUser` flag. These policies
are available for management features; no management CRUD endpoints are added
by the authentication branch. A municipal-superuser policy must still be
combined with municipality resource checks when management is implemented.
Administrators have no implicit bypass for applicant or municipal resources.

## Resource scope

- Applicant application scope uses the authenticated applicant UUID.
- Case-worker application scope uses the current municipality ID.
- Documents and sign plans require access to their owning application before
  metadata is returned, files are uploaded, or stored objects are deleted.
- Actors require at least one linked application, and every linked application
  and contact person's application must be within scope. Actors shared across
  scopes are omitted from lists and denied for reads, updates, and deletion.
- Resource checks return `404` for inaccessible records to avoid disclosing
  their existence. Scoped draft writes retain the existing `409` response for
  a draft that cannot be edited or submitted.

Draft creation binds `Application.applicantId` to the authenticated applicant.
Submission connects that same applicant rather than creating an account from
form fields, and persists the selected supported `municipalityId`.
Existing applications retain a nullable municipality assignment; no municipality
is guessed from an assigned employee or unverified form snapshot. Such records
are unavailable to case workers until their assignment is verified. Applicants
can continue accessing records already linked to their account.

The road-permit routes are applicant operations. Municipal employees can use
implemented actor/document/sign-plan operations within their municipality;
application-processing operations must add explicit policies when implemented.
Contact-person routes require applicant or case-worker access to the owning
application, and contact creation also checks the actor's resource scope.
Generated application placeholder routes remain denied.
The existing development-only draft overview remains development-only.

## Onboarding integration

Applicant registration and pending-registration consumption belong to another
branch. This branch retains `@AllowOnboarding()` and `@AllowAnyAuthenticated()`
semantics, without resolving an onboarding token as an existing applicant.
The applicant branch must validate and consume its pending registration, create
the applicant, and issue the ordinary access session. Existing owned-draft and
resource operations then work using that applicant UUID. Registration must not
be made public to bypass these checks.

## Verification

The authorization HTTP suite uses real signed JWTs and isolated PostgreSQL
fixtures. It covers applicant and municipality isolation, shared actors,
unauthorized storage operations, draft ownership, administrator-only policies,
current superuser flags, inactive applicants, and deleted principals.

Run from the repository root:

```bash
bun run --cwd apps/api db:deploy
bun run --cwd apps/api test
bun run --cwd apps/api test:api
```

These checks cover API access. Existing public object-storage URLs are outside
the API guards; private file delivery needs a separate storage-access design.
