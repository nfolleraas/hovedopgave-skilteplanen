# Automatic token refresh and sliding inactivity timeout

**Status** — Proposed. Applies to signed-in applicants, case workers and administrators.

Active users should be able to keep working through access token expiry.
When a user stops interacting, the API must enforce the inactivity deadline
even if the browser is asleep or an access token is still valid.

## Session rules

| Setting                             | Seconds | Behavior                                                            |
| ----------------------------------- | ------: | ------------------------------------------------------------------- |
| `AUTH_ACCESS_TOKEN_TTL_SECONDS`     |     600 | Keep the current 10-minute access token. Renew on demand.           |
| `AUTH_SESSION_IDLE_TIMEOUT_SECONDS` |    1800 | Proposed 30-minute window from login or the last accepted activity. |
| `AUTH_REFRESH_TOKEN_TTL_SECONDS`    |  604800 | Keep the existing seven-day limit measured from login.              |

Use server time. The effective deadline is the earlier of
`lastActivityAt + idleTimeout` and `absoluteExpiresAt`. At or after that
instant, reject access, activity and refresh. Only a new login starts a new
session. The idle window is configurable independently of token lifetime.

**Example** — Log in at 12:00. At 12:12, opening a case renews the expired
access token automatically. Typing in a form until 12:25 moves the idle
deadline to 12:55 once the API accepts that last activity. A background
request at 12:50 cannot extend it. At 12:55 the API denies access even if
the browser still holds cookies.

Keep onboarding tokens and the one-use OIDC `AuthTransaction` on their
existing fixed deadlines. This plan covers local sessions. Provider logout
is covered separately in the [SSO logout plan](keycloak-logout-plan.md).
Local expiry alone does not guarantee another credential prompt at the provider.

## 1. Enforce both deadlines in the API

- [ ] Add and validate the positive idle timeout in [auth configuration](apps/api/src/config/auth.config.ts),
  the example environment, test setup and deployment configuration. Document
  the settings in [authentication persistence](docs/technical/authentication-persistence.md).
- [ ] Add an `AuthSession` model and migration in the [authentication schema](apps/api/prisma/domain/authentication.prisma).
  Store a random session ID, actor, principal ID, creation time, last activity,
  absolute expiry and optional revocation time. Create one session per login,
  including completed registration. Link every rotated refresh token to the
  same session. Separate browser logins for one account stay independent.
- [ ] Include the stable session ID as `sid` in signed access JWTs. Keep
  `jti` unique per token. In [JwtAuthGuard](apps/api/src/modules/security/guards/jwt-auth.guard.ts),
  verify the JWT first, then check the matching session, actor, principal,
  revocation and deadlines through a repository. Preserve public and onboarding
  rules. Budget one indexed session lookup per protected request.
- [ ] Extend the [refresh repository](apps/api/src/modules/security/refresh-token/refresh-token.repository.ts)
  to check the session inside the existing rotation transaction. Preserve
  hashed tokens, single-use rotation, reuse detection, account eligibility
  and audit events. Rotation must leave both deadlines unchanged. Serialize
  rotation and revocation for the same session so logout wins any race.
- [ ] Revoke the session and its remaining refresh capability on logout.
  Apply logout-all to every session of that actor and principal. Make signed
  access tokens unusable immediately after revocation. Keep logout available
  with an expired access cookie.
- [ ] For rollout, plan a one-time sign-in for existing sessions without
  `sid`. Revoke legacy refresh tokens and reject legacy access tokens during
  the coordinated API/web release. Document the user impact before deploying.

## 2. Refresh access transparently

Reuse `POST /api/auth/refresh`. The [controller](apps/api/src/modules/security/auth.controller.ts)
already sets replacement HttpOnly cookies and returns `204`. React needs no
token values and should never store them.

- [ ] Give protected requests a distinct guard-level `401` code for a missing
  or expired access cookie. Distinguish it from a terminal expired or revoked
  session. Only retry requests rejected before their handler ran.
- [ ] In the [shared web client](apps/web/src/api/client.api.ts), on a
  refreshable rejection, await one refresh and replay the request once.
  Include `GET /api/auth/me` before [getSession()](apps/web/src/api/auth.api.ts)
  converts a `401` to a signed-out result. Cover direct protected requests in
  [case workers](apps/web/src/api/case-workers.api.ts) and
  [municipalities](apps/web/src/api/municipalities.api.ts) using the same logic.
  Preserve request bodies and cancellation. Never replay a consumed stream.
- [ ] Exclude login, logout, refresh itself, onboarding-only operations,
  third-party calls and `403` responses. Do not retry writes after timeouts
  or ambiguous failures. Never run a periodic refresh merely because a tab is open.
- [ ] Share one in-flight refresh promise per tab. Coordinate tabs with a
  same-origin browser lock. After acquiring it, recheck access with a
  non-refreshing `/auth/me` request so a waiting tab can reuse renewed cookies.
  If locking is unavailable or rotation loses a race, recheck once before
  declaring the session invalid. Keep server-side single-use checks intact.
- [ ] Cancel queued retries on logout, cancellation or account change. Never
  replay another user's request after a new login. On final authentication
  failure, clear protected state across tabs and return to `/login` once.
  Handle offline and server errors as temporary failures, preserving unsaved
  work and allowing retry. Review [requireSession](apps/web/src/app/require-session.ts),
  which currently redirects on any session lookup error.

## 3. Count meaningful activity and expire the UI

- [ ] Return server time and the effective deadline from `GET /api/auth/me`
  for access sessions. Add protected `POST /api/auth/activity` returning the
  updated timing information. Accept no client timestamp. Atomically update
  only a still-active session using server time. A delayed request must
  never revive a session. Apply the API's cookie and origin protections.
- [ ] While a protected page is visible, report deliberate interaction such
  as clicking, typing, scrolling or navigating. Send no form contents or
  keystrokes. Send the first event promptly and coalesce bursts to at most
  one update per 30 seconds with a trailing update. Flush sooner near the
  deadline. The server's last accepted activity determines actual expiry.
- [ ] Exclude polling, automatic refresh, session checks, focus alone and
  idle timers. The activity request itself may need a token refresh first.
  Browser events are a usability signal and cannot prove a human is present.
- [ ] Share updated deadlines and logout events across tabs using
  `BroadcastChannel` without sharing tokens. Schedule a local expiry check
  using server timing. On wake, visibility change or deadline, hide protected
  data and recheck the session without recording activity. Another tab may
  have extended it. When offline, keep protected content hidden until verified.
- [ ] On confirmed expiry, stop timers and pending requests, clear private
  views and show a translated session-expired message at login. Keep normal
  manual logout compatible with the separate SSO flow.

## 4. Acceptance tests

- [ ] **API with a controlled clock** — Check just before, exactly at and
  just after both deadlines. Cover valid JWTs after idle expiry, rejected
  late activity, refresh without activity, rotation versus logout, reuse,
  legacy tokens, independent sessions, logout-all and unchanged onboarding.
- [ ] **Web unit tests** — Cover concurrent failures, one retry, refresh
  failure, exclusions, aborted requests, temporary outages, burst typing,
  hidden tabs, stale deadlines and switching accounts while requests wait.
- [ ] **Browser tests with shortened test-only lifetimes** — Keep editing a
  form past access expiry, then save once without losing input. Leave a
  dashboard polling without interaction and confirm it expires. Verify
  activity in one tab keeps the other signed in, logout reaches both, and
  continuous use still ends at the original absolute limit.
- [ ] Run `bun run check`, `bun run --cwd apps/api test`,
  `bun run --cwd apps/api test:api`, `bun run --cwd apps/web test:unit`
  and `bun run --cwd apps/web test:e2e`.

The [OWASP session management guidance](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html#session-expiration)
explains server-side idle and absolute expiry. Review the proposed durations
against project requirements before deployment.
