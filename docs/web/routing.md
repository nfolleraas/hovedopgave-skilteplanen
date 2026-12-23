# Routing

The web app uses React Router with two central definitions:

- `routePaths` in [`route-paths.ts`](../../apps/web/src/app/route-paths.ts)
  gives each URL a reusable name, such as `routePaths.createRoadPermit`.
- `routes` in [`router.tsx`](../../apps/web/src/app/router.tsx) lists route
  objects with their paths, components, middleware and loaders.

## How the setup works

1. [`main.tsx`](../../apps/web/src/main.tsx) creates the browser router and
   renders it with `RouterProvider`. It registers `routes` as children of the
   shared `App` layout. Login is public; the other pages, including the
   not-found route, share a pathless parent with `sessionMiddleware`.
   The middleware verifies the session before loaders and actions run and
   preserves onboarding redirects. Each protected page's `sessionLoader`
   reads that session from router context, preserving `useLoaderData` for
   pages that need it. The former municipality overview has its own redirect
   loader instead. Individual routes can add actor authorization with
   `requireActors`.

2. [`App.tsx`](../../apps/web/src/app/App.tsx) renders the navbar, an `Outlet`
   for the matching page, and the footer.
3. If no route matches, the `*` route
   displays the not-found page.

The navbar and footer belong to the shared layout, so they appear on every page,
including the not-found page.

### Current routes

| Constant                               | URL                                                | Component                 |
| -------------------------------------- | -------------------------------------------------- | ------------------------- |
| `routePaths.home`                      | `/`                                                | `HomePage`                |
| `routePaths.application`               | `/ansoegning`                                      | `ApplicationPage`         |
| `routePaths.createRoadPermit`          | `/ansoegning/opret-vejtilladelse`                  | `CreateRoadPermitPage`    |
| `routePaths.login`                     | `/login`                                           | `LoginPage`               |
| `routePaths.applicationOverview`       | `/ansoegninger`                                    | `ApplicationOverview`     |
| `routePaths.reviewApplication`         | `/sagsbehandler/ansoegninger/:caseNumber`          | `ApplicationReviewPage`   |
| `routePaths.reviewApplicationFeedback` | `/sagsbehandler/ansoegninger/:caseNumber/feedback` | `ApplicationFeedbackPage` |

These page routes are siblings under the session-protected parent. A URL such as
`/ansoegning/opret-vejtilladelse` does not automatically render inside
`ApplicationPage`; it renders `CreateRoadPermitPage` directly.

## Adding a new path

For example, to add `/ansoegning/opret-gravetilladelse`:

1. Create the page component under
   [`apps/web/src/pages/`](../../apps/web/src/pages/), following nearby page
   structure. In this example, create
   `application-page/create-digging-permit/index.tsx` and default-export a
   `CreateDiggingPermitPage` component. Read the
   [stylesheet](styles/stylesheet.md) before implementing the UI.
2. Import the component in
   [`router.tsx`](../../apps/web/src/app/router.tsx):

   ```tsx
   import CreateDiggingPermitPage from '../pages/application-page/create-digging-permit';
   ```

3. Add a property to `routePaths` in `route-paths.ts`, keeping its `as const`:

   ```tsx
   createDiggingPermit: '/ansoegning/opret-gravetilladelse',
   ```

4. Add a route object to the protected parent's `children` in `router.tsx`:

   ```tsx
   {
     path: routePaths.createDiggingPermit,
     Component: CreateDiggingPermitPage,
     loader: sessionLoader,
   },
   ```

Both entries are required. A path constant alone does not register a page.
No change to `App.tsx` or `main.tsx` is needed for a normal new page.

### Definition conventions

- Use descriptive camelCase keys in `routePaths`, such as `createDiggingPermit`.
- Follow the existing Danish URL names with lowercase, hyphen-separated words.
- Define full paths starting with `/`, without a trailing slash except for home.
- Use `routePaths.someName` for route paths and navigation links.
- Set `Component` to the component itself, rather than a JSX element.
- Registered page components must work without required props.
- Declare additional middleware directly on a route when it needs extra checks.
- A custom loader replaces `sessionLoader`; explicitly return the session if
  its page needs it through `useLoaderData`.

## Choosing which actors can access a page

Add `requireActors` to a protected route's middleware in `router.tsx`:

```tsx
{
  path: routePaths.createAdministrator,
  Component: CreateAdministratorPage,
  middleware: [requireActors(['ADMINISTRATOR'])],
  loader: sessionLoader,
},
```

The supported actors are `APPLICANT`, `CASE_WORKER` and `ADMINISTRATOR`.
Any actor in the array can access the page. Omit the actor guard to allow
all actors with a valid session; an empty array denies every actor.
Keep this guard inside the parent protected by `sessionMiddleware` so it
can read the verified session without another `/auth/me` request.
Denied actors return to the last successfully rendered page, preserving its
query string and hash, before the forbidden page's loaders or actions run.
A dismissible toast explains that navigation was blocked. Direct visits without
a previous application page fall back to home. If the previous page is itself
the denied route (for example after losing a role), home prevents a redirect loop.
Signed-out users still go to login, and onboarding users still go to their
matching registration form.

Administration routes allow administrators, municipality management routes
allow municipal superusers, and application and registration routes allow
applicants. Home and profile remain shared between actors. Municipality and
resource permissions remain enforced by the API; an actor guard alone does not
grant those permissions.

For routes that require an individual permission, add another middleware check:

```tsx
middleware: [
  requireActors(['CASE_WORKER']),
  requireMunicipalSuperuser,
],
```

`caseWorkerList`, `caseworkerMunicipality` and `updateMunicipality` use this
superuser check. It fetches `/case-workers/me` with the navigation's abort
signal and requires a boolean `isSuperUser: true`. The check runs on each
navigation and revalidation so a revoked permission is not cached. A regular
case worker receives the same previous-page redirect and blocked-navigation
toast. A `401` redirects to login; unavailable or malformed permission responses
stop the navigation through the route error boundary. The API independently
enforces superuser permission and municipality scope.

## Linking to a route

Import `routePaths` and use React Router's `Link` for internal navigation. For
example, from a component directly inside a page folder:

```tsx
import { Link } from 'react-router';
import { routePaths } from '../../app/route-paths.js';

// Inside the component's returned JSX:
<Link to={routePaths.createRoadPermit}>Opret vejtilladelse</Link>;
```

Adjust the relative import to match the component's location. MUI buttons can
also use `component={Link}` with `to={routePaths.someName}`. The existing
[`CTAButton`](../../apps/web/src/components/ui/button/CTAButton.tsx) already
wraps this behavior; pass the route constant through its `to` prop.

Adding a route does not automatically add a navbar tab. If it belongs in the
main navigation, add it to `navigationItems` in
[`navbar.tsx`](../../apps/web/src/components/layout/navbar/navbar.tsx) and add
its translated label to the locale files. The navbar matches section prefixes,
so `/ansoegning/opret-vejtilladelse` already highlights the application tab.

## Page sections versus URL routes

[`ChooseMunicipalityAndTitlePage`](../../apps/web/src/pages/application-page/create-road-permit/pages/ChooseMunicipalityAndTitlePage.tsx)
is a section inside the road-permit page. Despite its name, it has no separate
route. The road-permit
[`index.tsx`](../../apps/web/src/pages/application-page/create-road-permit/index.tsx)
defines a `categories` array, and
[`MasterDetailGrid`](../../apps/web/src/components/layout/masterDetail/masterDetail.tsx)
uses local React state to choose which section to show.

To add another form step with the same behavior, add it to `categories`.
The URL stays `/ansoegning/opret-vejtilladelse`; browser back/forward does not
switch between those steps. Actor creation and editing use dialogs inside
step 4 and the current draft's case number; they have no standalone routes.
If a step needs its own shareable URL, define its routing explicitly.

## Checking a new route

Open the new URL directly, follow the link to it, refresh the page, and check
browser back/forward navigation. Also confirm that an unknown URL still shows
the not-found page. For code changes, run from the repository root:

```bash
bun run check
bun run --filter web build
```

When deploying, the web server must serve the app's `index.html` for frontend
paths such as `/ansoegning/opret-vejtilladelse`. `BrowserRouter` needs this
fallback for direct links and refreshes to work.
