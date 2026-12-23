# Skilteplanen logout with Signicat and Keycloak

**Status** — Proposed implementation. This extends the original Keycloak plan
to cover private and business applicants using MitID through Signicat.

## Expected behavior

Choosing **Log out** ends the Skilteplanen session and starts logout at the
provider that authenticated that session. Today, [the logout handler](apps/api/src/modules/security/auth.controller.ts)
only revokes the local refresh token and clears cookies. The provider can
silently sign the previous user back in on a shared browser.

| Sign-in method                                                    | Where the browser goes after local logout                  |
| ----------------------------------------------------------------- | ---------------------------------------------------------- |
| Private or business MitID, including a newly registered applicant | Signicat's OIDC end-session endpoint                       |
| Municipal case worker                                             | The Keycloak realm used at login, such as Odense or Aarhus |
| Local administrator                                               | Skilteplanen login page                                    |

Each session uses one provider. Do not send the browser through unrelated
realms or sign out a different account just because it has a cookie in the
same browser. This plan covers the navbar's current-session logout.
Leave `logout-all`, expiration policies and login `AuthTransaction` behavior unchanged.

**Provider limits** — [Signicat logout](https://developer.signicat.com/docs/eid-hub/oidc/oidc-implementation/#single-log-out-slo)
ends Signicat's OIDC session. A separate MitID or eID and Wallet Hub session
can survive. [Keycloak logout](https://www.keycloak.org/docs/latest/server_admin/index.html#oidc-logout)
can affect other applications sharing the realm's browser session. Explain
these effects to users and verify them before production rollout.

## 1. Configure the providers

- [ ] Register the exact return URL for each environment. Use
  `http://localhost:5173/login` for local development where permitted and
  HTTPS for deployed environments. Keep login callbacks separate. Add
  `SIGNICAT_POST_LOGOUT_REDIRECT_URI` and `KEYCLOAK_POST_LOGOUT_REDIRECT_URI`
  to the respective [API configuration](apps/api/src/config/) and
  `apps/api/.env.example`. Validate each when its provider is enabled.
- [ ] **Signicat** — In the Dashboard, edit the OIDC client's URIs. Set
  **Post Logout Redirect URI** and enable **Automatic Redirect to Logout Url**.
  Extend [Signicat discovery](apps/api/src/modules/security/mitid/signicat.provider.ts)
  to read `end_session_endpoint`. Validate the issuer, HTTPS origin and
  expected path `/auth/open/connect/endsession` against trusted configuration.
  Send `id_token_hint` and `post_logout_redirect_uri` for automatic logout.
  Without a valid hint, open the bare end-session endpoint for confirmation.
  Signicat cannot automatically return the user to the app in that flow.
- [ ] **Keycloak** — Set **Valid post logout redirect URIs** for
  `municipal-api` in both [realm imports](.devcontainer/keycloak/).
  Update existing realms in the admin console because imports skip them.
  Use the validated browser issuer plus
  [`/protocol/openid-connect/logout`](https://www.keycloak.org/securing-apps/oidc-layers).
  Send `client_id`, `post_logout_redirect_uri` and, when available, the
  matching `id_token_hint`. Without a hint, allow Keycloak to ask for confirmation.
  Check the client's logout confirmation setting if automatic return is desired.
  Never send the browser to the internal Compose hostname.
- [ ] Test the two providers in the sandbox before finalizing token storage.
  Verify form POST support, confirmation behavior, expired hints and the
  registered return URLs. Document the settings in the [Signicat](docs/api/signicat.md)
  and [Keycloak](docs/api/keycloak.md) guides.

## 2. Remember which SSO session to end

The API currently discards provider ID tokens after verification. Automatic
logout changes that design. A Skilteplanen JWT or a hash of the provider
token cannot serve as the original ID token hint.

- [ ] Add a migration for server-side logout context scoped to one browser
  session. Store the verified provider, issuer, encrypted ID token and expiry.
  Keep the encryption key outside the database. Retain the hint only while
  usable and delete it on logout, revocation or expiry. Keep provider access
  tokens, client secrets and raw refresh tokens out of this record.
- [ ] Populate the context after the verified [MitID](apps/api/src/modules/security/mitid/mitid.service.ts)
  or [municipality](apps/api/src/modules/security/municipality/municipality.service.ts)
  callback. For new applicants, bind it to pending onboarding and transfer
  it when [registration](apps/api/src/modules/applicants/applicants.controller.ts)
  issues the session. Handle logout during onboarding through the verified
  onboarding cookie, which has no refresh cookie.
- [ ] Preserve the context across refresh rotation. Use the original issuer
  even if a worker changes municipality. Recheck that it is still trusted
  using the configured Signicat issuer or the original realm binding and
  [KeycloakProvider.supports](apps/api/src/modules/security/municipality/keycloak.provider.ts).
  Never infer a different provider from a new assignment or a request parameter.
- [ ] Keep provider tokens out of React, application URLs, logs, traces and
  audit events. Update the authentication design and retention documentation
  to describe this narrow exception to discarding ID tokens.

## 3. Complete local logout before browser navigation

1. Keep `POST /api/auth/logout`. Resolve the session from the refresh cookie
   even if the access token expired. In the [refresh token repository](apps/api/src/modules/security/refresh-token/refresh-token.repository.ts),
   revoke the current token, record the local logout and claim its logout
   context atomically. Only one concurrent request can claim it. Invalidate
   pending onboarding when applicable. Clear the local cookies on success.
2. For SSO, create a short-lived, single-use handoff bound to this browser
   with an opaque HttpOnly cookie. Transfer the needed context to it and
   delete it on use or timeout. Keep provider network calls out of the
   local revocation transaction. Use the response contract below.
3. In [logout()](apps/web/src/api/auth.api.ts) and [signOut()](apps/web/src/components/layout/navbar/navbar.tsx),
   navigate the top-level browser to a fixed same-origin continuation route
   for SSO. Skip route revalidation in that branch. An Axios redirect alone
   cannot navigate the page. Keep duplicate-click protection.
4. The continuation route consumes the handoff, clears its cookie and sends
   the browser to the validated provider endpoint. Prefer an API-rendered,
   auto-submitted form POST with a manual submit button, `Cache-Control: no-store`,
   `Referrer-Policy: no-referrer` and a restrictive content security policy.
   Allow only the selected provider as the form destination. If a provider
   cannot accept form POST, use its confirmation flow without a hint rather
   than placing the ID token in browser history. No arbitrary return URLs.
5. On completion, return to `/login` where supported. If confirmation is
   needed, explain the remaining step before navigation. If the user cancels
   or the provider is offline, local logout stands. A redirect alone does
   not prove SSO logout succeeded.

| API outcome                                    | Response and web behavior                                                  |
| ---------------------------------------------- | -------------------------------------------------------------------------- |
| SSO handoff ready                              | `200 { "ssoLogout": "pending" }` → navigate to `/api/auth/logout/continue` |
| Local administrator or no identifiable session | Existing `204` → revalidate locally                                        |
| Known SSO session but no trusted destination   | `200 { "ssoLogout": "unavailable" }` → show translated warning on login    |
| Local revocation failed                        | Preserve the error response and retry dialog                               |

For a missing or expired handoff, return to login with the same warning.
For an old session without a hint, use confirmation only when its provider
can be identified safely. Never report that the provider session ended
when only local logout is known to have succeeded.

## 4. Verify before release

- [ ] API tests cover both providers, both realms, private and business
  onboarding, rotation, expired access with valid refresh, missing or expired
  hints, disabled providers, invalid issuers, concurrent requests and replay.
  Verify revocation, cookie clearing, handoff expiry and token redaction.
- [ ] Web tests cover top-level navigation, local admin logout, warnings,
  duplicate clicks and retry. Confirm React never receives a provider token.
- [ ] **Signicat sandbox** — Log out and sign in again in the same browser
  for private and business MitID, including after registration. Verify the
  Signicat OIDC session ended. Check for separate upstream SSO if a previous
  identity reappears. Repeat without a valid hint and complete confirmation.
- [ ] **Keycloak** — Sign in to Odense as `anna.jensen`, log out and select
  Odense again without clearing cookies. Sign in as `superbruger` and verify
  `GET /api/auth/me` identifies the new worker. Repeat in Aarhus with
  `jørgen.hansen` and `superbruger`. Verify only the original realm was used.
- [ ] For each provider, cancel confirmation or stop the provider after
  login. Verify protected pages require authentication and the previous
  refresh token fails. Check the app makes no claim of successful SSO logout.
- [ ] Run `bun run check`, `bun run --cwd apps/api test`,
  `bun run --cwd apps/api test:api`, `bun run --cwd apps/web test:unit`
  and `bun run --cwd apps/web test:e2e`.
