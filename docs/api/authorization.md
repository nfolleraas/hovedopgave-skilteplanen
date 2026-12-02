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
