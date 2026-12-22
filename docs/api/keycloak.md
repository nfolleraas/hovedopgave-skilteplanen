# Keycloak municipal SSO

Skilteplanen uses a local Keycloak realm to simulate corporate login for
Odense and Aarhus Kommune. Municipality records are development data, and the employees
are fictional. Keycloak replaces the planned Microsoft Entra integration, but
it does not replace Skilteplanen sessions.

NestJS is the confidential OpenID Connect client. React only navigates to
`GET /api/auth/municipality/start?municipalityId=<id>`; it never receives Keycloak configuration,
client credentials, access tokens, or ID tokens. After a successful callback,
the API issues the same `HttpOnly` Skilteplanen access and refresh cookies used
by the other authenticated actors.

This simulation is not KOMBIT's Context Handler, the official municipal SAML
federation, or a source of real municipality-issued permissions.

## Local URLs

| Purpose                     | URL                                                                      |
| --------------------------- | ------------------------------------------------------------------------ |
| Browser and token issuer    | `http://localhost:8080`                                                  |
| API-to-Keycloak backchannel | `http://keycloak:8080`                                                   |
| Realm                       | `odense-municipality`                                                    |
| API login start             | `http://localhost:5173/api/auth/municipality/start?municipalityId=10017` |
| Registered callback         | `http://localhost:5173/api/auth/municipality/callback`                   |

The browser-facing issuer and Compose backchannel deliberately use different
hosts. Keycloak is configured with `KC_HOSTNAME=http://localhost:8080`, so its
tokens have the stable browser-facing issuer. The API fetches discovery, token,
UserInfo, and JWKS endpoints over the private Compose hostname.

## Realm import and backend client

The dev container mounts
`.devcontainer/keycloak/odense-municipality-realm.json` into Keycloak's import
directory and starts Keycloak with `--import-realm`. On the first start of a new
Keycloak database, this creates the realm, client, roles, claims, and fictional
employees automatically. Keycloak skips the import when the realm already
exists, so later JSON changes do not overwrite local realm state.

The imported OpenID Connect client has these settings:

| Setting               | Value                                                  |
| --------------------- | ------------------------------------------------------ |
| Client ID             | `municipal-api`                                        |
| Client authentication | On                                                     |
| Standard flow         | On                                                     |
| Direct access grants  | Off                                                    |
| Implicit flow         | Off                                                    |
| Service accounts      | Off                                                    |
| PKCE method           | `S256`                                                 |
| Valid redirect URI    | `http://localhost:5173/api/auth/municipality/callback` |

The client secret is substituted from `KEYCLOAK_CLIENT_SECRET` during import.
The fictional employees intentionally use the hardcoded password `password`.
This known security weakness is accepted because these local simulation users
will never be used as real accounts. Do not copy this credential setup to a
deployed environment. The client is confidential because NestJS performs the
code exchange; do not create `VITE_KEYCLOAK_*` variables or install a Keycloak
adapter in React.

## Configure municipal claims

The import creates these realm roles:

- `municipal-employee`
- `caseworker`
- `department-manager`
- `municipal-admin`

It also adds these protocol mappers to `municipal-api`:

1. A hardcoded string claim named `municipality_id` with value
   `10017`, the stable seeded Odense municipality ID. Include it in the ID
   token and UserInfo.
2. A realm-role mapper using the token claim name `realm_access.roles`.
   Include it in the ID token and UserInfo.

The imported fictional employees are:

| Username       | Fixed subject                          | Roles                              |
| -------------- | -------------------------------------- | ---------------------------------- |
| `anna.jensen`  | `11111111-1111-4111-8111-111111111111` | `municipal-employee`, `caseworker` |
| `lars.nielsen` | `22222222-2222-4222-8222-222222222222` | `municipal-employee`               |

All users have the intentionally insecure local password `password`. A user
must have `caseworker` to complete the current municipal login flow.

## API environment

Configure the following values in the uncommitted dev-container environment or
`apps/api/.env`:

```dotenv
KEYCLOAK_ENABLED=true
KEYCLOAK_BASE_URL=http://localhost:8080
KEYCLOAK_BACKCHANNEL_BASE_URL=http://keycloak:8080
KEYCLOAK_CLIENT_ID=municipal-api
KEYCLOAK_CLIENT_SECRET=<generated-client-secret>
KEYCLOAK_REDIRECT_URI=http://localhost:5173/api/auth/municipality/callback
KEYCLOAK_SCOPES=openid profile email
KEYCLOAK_REQUIRED_ROLE=caseworker
```

Set both base URLs without a realm path. The API appends `/realms/<realm>`
for the selected municipality.

`KEYCLOAK_CLIENT_SECRET` must be identical for the realm import and the API.

Keycloak remains disabled when `KEYCLOAK_ENABLED` is absent or `false`, so the
API can start before the realm has been provisioned.

## Link a pre-provisioned case worker

Successful Keycloak authentication never creates a case worker automatically.
Run the development seed from the repository root:

```bash
bun run --cwd apps/api db:seed
```

The case-worker seeder links Anna, Jørgen, and each municipality's superuser
to their fixed Keycloak subjects. It is idempotent and may be run repeatedly.
Municipality seeding runs first so Odense (`10017`) and Aarhus (`10025`) exist.

Both realms include username `superbruger` with password `password`, named
`Superbruger Odense` and `Superbruger Aarhus`. Their employee numbers are
`ODENSE001` and `AARHUS001`, respectively, and both use
`superbruger@example.test`. Superuser permissions come from the seeded
`isSuperUser` flag; case workers have no application password.
Existing Keycloak realms skip JSON imports, so add these users with their fixed
IDs through Keycloak administration or reimport the realms before testing login.
Before login, the application database must contain:

1. A `CaseWorker` assigned to the correct municipality.
2. A `MunicipalityAuthProvider` with:
   - `provider = KEYCLOAK`
   - the full realm issuer, e.g. `http://localhost:8080/realms/odense-municipality`
   - the municipality ID as `municipalityClaim`, e.g. `10017` for Odense
   - the same municipality as the case worker
3. A `CaseWorkerExternalIdentity` connecting that provider to the case worker,
   with `subject` equal to the Keycloak user's immutable ID (`sub`).

Lars is intentionally not linked because he lacks the Keycloak `caseworker`
role and is used to verify the forbidden-login path.

Usernames and email addresses are not identity keys. A verified issuer,
subject, municipality claim, required role, and stored municipality assignment
must all agree before the API issues a session.

## Backend flow

1. The start endpoint validates the optional local return path.
2. The API stores hashed state and nonce plus a PKCE verifier in a ten-minute,
   one-use `AuthTransaction`.
3. The browser is redirected to Keycloak with server-controlled parameters.
4. The callback consumes the transaction before exchanging the code.
5. The provider adapter validates the ID-token signature, issuer, audience,
   expiry, and nonce through discovery and JWKS, then binds UserInfo to the same
   subject.
6. The service checks `municipality_id`, the configured role, the external
   identity link, and the stored municipality.
7. The API synchronizes the linked worker's name and verified email.
8. An eligible case worker receives Skilteplanen access and refresh cookies;
   provider tokens are discarded and never returned to React or logged.

Unknown or mismatched employees receive `403`. Invalid, expired, replayed, or
provider-rejected callbacks receive `401`. Provider unavailability during login
start receives `503`.

## Case worker profile ownership

Keycloak owns the name and email of each linked worker. The API always
requests the `email` scope, including for existing configurations that list
only `openid profile`. Configure each realm to provide a non-empty `name`,
a valid `email` and boolean `email_verified` set to `true`. The API prefers
UserInfo and falls back to the signed ID token for missing claims. The email
and its verification flag must come from the same source.

At municipal sign-in the API updates only `CaseWorker.name` and
`CaseWorker.email` in PostgreSQL. The API rejects missing or unverified
identity information and denies login if another worker in that municipality
already uses the address. It never links accounts by email. A failed sync
prevents a new session. Phone numbers, employee numbers, municipality and
superuser privileges remain local.

An existing application session continues to show the last synchronized
values. To check a change, edit a test user's name or verified email in
Keycloak, sign out of Skilteplanen and complete municipal login again. Check
the greeting and `GET /api/case-workers/me`. Refreshing the application token
alone does not run the provider callback.

The management list identifies linked accounts with `identityManaged: true`.
When editing these accounts, submit only `phoneNumber` and `isSuperUser` to
`PATCH /api/case-workers/:employeeNumber`. The API rejects attempts to write
name or email. Unlinked workers still need initial contact details during
local setup. Linking an account requires the identity mapping described above.

## Municipality selection

The login dropdown reads `GET /api/auth/municipality/choices`. It lists the
names and IDs of municipalities with valid Keycloak bindings, sorted by name.
With Keycloak disabled the list is empty. Login requires an explicit selection
at `/api/auth/municipality/start?municipalityId=<id>`.

Development seeds Odense (`10017`) and Aarhus (`10025`). To add a municipality,
configure its realm with the shared client settings, callback, scopes and role.
Register a `MunicipalityAuthProvider` for the municipality with provider
`KEYCLOAK`, issuer `<KEYCLOAK_BASE_URL>/realms/<realm>` and the decimal
municipality ID as `municipalityClaim`. Use the same ID in the realm's
`municipality_id` mapper and link the case workers as described above.
Realm names may contain ASCII letters, digits, underscores, hyphens and
non-leading dots. The API checks the binding at login start and callback.
Missing or invalid bindings make login unavailable for that municipality.

The municipality ID is included in the random authorization state before its
hash is stored. The callback consumes that full hash before selecting a realm,
so changing the municipality prefix invalidates the transaction. Each realm has
separate discovery and JWKS caches. The verified municipality claim must match
the selection before the stored case-worker identity is used.

The Aarhus `municipality_id` mapper must contain `10025`. The development
seeder links Jørgen Hansen's fixed subject to Aarhus; Bent remains unlinked.
Run `bun run --cwd apps/api db:seed` to provision the application-side identity.
Existing realms are not overwritten by startup imports: update the Aarhus
mapper in Keycloak if it still contains Odense's `10017` value.

## Browser login notices

MitID and municipal browser outcomes redirect to `/login` without a result
query parameter. The backend sets `sk_login_result`, a notice cookie scoped to
`/login` with a 60-second lifetime, SameSite=Lax, and the configured Secure flag.
The login page validates the notice, initializes React state, and clears the
cookie after mounting. Refreshing therefore does not replay the message.
Only the display status is JavaScript-readable; session cookies remain HttpOnly.
Session-check routing failures use the same handoff to display their notice.
JSON clients continue receiving the existing status responses and HTTP errors.

Login actions also remember the public service name in `sk_login_service` for
up to ten minutes, covering the external provider round trip. Municipal login
uses the name selected from the municipality list; MitID identifies its private
or business service. The login page reads that name into state, clears both
notice cookies, and shows a dismissible alert naming the unavailable service.
