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
true })` additionally requires the current `isSuperUser` flag. Municipal superusers manage case workers and
municipality details within their own municipality. Administrators create
municipalities and their first superuser. They can also read and update any
municipality and manage its staff through `/api/municipalities/:id/case-workers`.
The URL determines the administrator's target municipality. Municipal superusers
continue to use `/api/case-workers` within their own municipality. Both paths
preserve managed identities and the last superuser. The municipality list is public.

## Reading the signed-in user's profile

Applicants and caseworkers use the standard MitID and municipality login
flows, including when testing with [seeded accounts](seeders.md). There is no
development applicant login or identity override.

`GET /api/auth/me` returns the cookie-backed session. For example, a signed-in
case worker receives the following JSON.

```json
{ "actor": "CASE_WORKER", "subject": "EMP42", "tokenUse": "ACCESS" }
```

With an `ACCESS` session, select one endpoint by `actor`. The API resolves
the record from the verified session subject. No ID, request body or role
header is needed. A successful response is a JSON object with
`Cache-Control: no-store`. All three responses contain `name` and `email`.

| Session actor   | GET endpoint             | Additional response fields                                                          |
| --------------- | ------------------------ | ----------------------------------------------------------------------------------- |
| `APPLICANT`     | `/api/applicants/me`     | `phoneNumber`, `type` (`Private` or `Business`), `cvrNumber` (string or null)       |
| `CASE_WORKER`   | `/api/case-workers/me`   | `employeeNumber`, `phoneNumber`, `municipalityId` (number), `isSuperUser` (boolean) |
| `ADMINISTRATOR` | `/api/administrators/me` | `uuid`                                                                              |

For business applicants, `name` is the registered business name. Regular
case workers can read their own profile without municipal superuser access.
Applicants can update name, email and phone number. Administrators can update
name and email. `PATCH /api/case-workers/me` accepts only a phone number,
for example `{"phoneNumber":"20112233"}`. Name and email are read-only and
[synchronized from Keycloak at login](keycloak.md#case-worker-profile-ownership).
The home page only uses GET.

The [profile page](../../apps/web/src/pages/profile-page/index.tsx) at
`/profil` uses the session actor with `getProfile` and `updateProfile` in
[current-user.api.ts](../../apps/web/src/api/current-user.api.ts). Both
helpers return the validated contact fields displayed by the form. Editing
an administrator's email changes their login address. Business applicants
can view their CVR number. The form omits CVR, identifiers and permissions
from every update.

### Frontend integration

1. Reuse the session verified by [sessionMiddleware](../../apps/web/src/app/session-middleware.ts).
   On the home route, `useLoaderData<AuthSession>()` provides it directly.
   Routes with a custom loader return that loader's result instead. Pass the
   verified session along explicitly if such a page needs it.
2. Only load a profile for `tokenUse === 'ACCESS'`. An `ONBOARDING` subject
   identifies a pending registration. Let the router send that user to the
   appropriate registration form.
3. For a greeting, call
   [getCurrentUserName](../../apps/web/src/api/current-user.api.ts) with the
   session and an `AbortSignal`. The helper selects the endpoint and validates
   the name. For additional fields, validate them against the matching response
   above. Use `apiClient.get<unknown>('/case-workers/me', signal)` for example.
   The client supplies the `/api` prefix and the browser sends same-origin
   cookies automatically.
4. Follow [HomePage](../../apps/web/src/pages/home-page/index.tsx) to cancel
   stale requests when the route or session changes. Keep personal data out
   of persistent storage. The greeting falls back to translated generic text
   while loading or if the profile is unavailable.

Profile reads return `401` for a missing, expired or onboarding session and
for an unavailable account. Recheck the session before continuing protected
work. A `403` means the session role cannot access that endpoint. Check the
actor mapping and avoid retrying with other roles. The server enforces
permissions independently of the frontend.

## Resource scope

- Applicant application scope uses the authenticated applicant UUID.
- Case-worker application scope uses the current municipality ID.
- Administrators can access drafts, but not submitted applications.
- The application overview and direct case lookups use those same scopes.
  Only the owning applicant can save or resubmit corrections, and only while
  the application requires changes.
- Documents and sign plans require access to their owning application before
  metadata is returned, files are uploaded, or stored objects are deleted.
- Actors require at least one linked application, and every linked application
  and contact person's application must be within scope. Actors shared across
  scopes are omitted from lists and denied for reads, updates, and deletion.
- Resource checks return `404` for inaccessible records to avoid disclosing
  their existence. Scoped draft writes retain the existing `409` response for
  a draft that cannot be edited or submitted.

Applicants create drafts under their own UUID. Administrators can use
`GET /api/road-permit/applicants` and send the selected active applicant's
`applicantId` to `POST /api/road-permit`. The applicant owns the draft.
Administrators can list all drafts, work with their actors, contacts, areas,
documents and sign plans, and submit editable road permits on behalf of the
active applicant. Submission preserves the stored applicant and saves the
selected supported `municipalityId`. Administrator access through the draft
workflow ends when the application leaves Draft status.
Existing applications retain a nullable municipality assignment; no municipality
is guessed from an assigned employee or unverified form snapshot. Such records
are unavailable to case workers until their assignment is verified. Applicants
can continue accessing records already linked to their account.

Municipal employees can use
implemented actor/document/sign-plan operations within their municipality;
application-processing operations must add explicit policies when implemented.
Contact-person routes require access to the owning
application, and contact creation also checks the actor's resource scope.
The separate applicant draft list at `GET /api/road-permit/drafts` remains
development-only for applicants.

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
