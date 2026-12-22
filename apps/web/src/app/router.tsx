import type { ReactElement } from 'react';
import { Outlet, type RouteObject, replace, useLoaderData } from 'react-router';
import CreateAdministratorPage from '../pages/admin-administrators-page';
import CreateMunicipalityPage from '../pages/admin-municipalities-page';
import ApplicationFeedbackPage from '../pages/application-feedback-page';
import ApplicationPage from '../pages/application-page';
import CreateRoadPermitPage from '../pages/application-page/create-road-permit';
import CaseWorkersPage from '../pages/case-workers-page';
import CaseworkerMunicipalityPage from '../pages/caseworker-municipality-page';
import BusinessApplicantPage from '../pages/create-applicant-page/business.js';
import PrivateApplicantPage from '../pages/create-applicant-page/private.js';
import HomePage from '../pages/home-page';
import LoginPage from '../pages/login-page';
import ProfilePage from '../pages/profile-page/index.js';
import ReviewApplicationsPage from '../pages/review-applications-page';
import ApplicationReviewPage from '../pages/review-applications-page/application-review-page.js';
import type { AuthSession } from '../types/auth.types.js';
import { NotFoundPage } from './App.js';
import { routePaths } from './route-paths.js';
import {
  requireActors,
  requireMunicipalSuperuser,
  sessionLoader,
  sessionMiddleware,
} from './session-middleware.js';

/**
 * Redirects the former municipality overview route to the creation form.
 * @returns The replacement navigation response.
 */
function redirectToCreateMunicipality(): Response {
  return replace(routePaths.createMunicipality);
}

/**
 * Resets protected page state when revalidation identifies a different account.
 * @returns The current page keyed by the verified session identity.
 */
function SessionOutlet(): ReactElement {
  const { actor, subject, tokenUse } = useLoaderData<AuthSession>();
  return <Outlet key={`${tokenUse}:${actor}:${subject}`} />;
}

export const routes = [
  {
    path: routePaths.login,
    Component: LoginPage,
  },
  {
    middleware: [sessionMiddleware],
    Component: SessionOutlet,
    loader: sessionLoader,
    // Keep the parent in sync with child loaders using the same session check.
    shouldRevalidate: () => true,
    children: [
      {
        path: routePaths.home,
        Component: HomePage,
        loader: sessionLoader,
      },
      {
        path: routePaths.application,
        middleware: [requireActors(['APPLICANT', 'ADMINISTRATOR'])],
        Component: ApplicationPage,
        loader: sessionLoader,
      },
      {
        path: routePaths.createRoadPermit,
        middleware: [requireActors(['APPLICANT', 'ADMINISTRATOR'])],
        Component: CreateRoadPermitPage,
        loader: sessionLoader,
      },
      {
        path: routePaths.profile,
        Component: ProfilePage,
        loader: sessionLoader,
      },
      {
        path: routePaths.createMunicipality,
        middleware: [requireActors(['ADMINISTRATOR'])],
        Component: CreateMunicipalityPage,
        loader: sessionLoader,
      },
      {
        path: routePaths.createAdministrator,
        middleware: [requireActors(['ADMINISTRATOR'])],
        Component: CreateAdministratorPage,
        loader: sessionLoader,
      },
      {
        path: routePaths.adminMunicipalities,
        middleware: [requireActors(['ADMINISTRATOR'])],
        Component: CreateMunicipalityPage,
        loader: redirectToCreateMunicipality,
      },
      {
        path: routePaths.caseWorkerList,
        middleware: [
          requireActors(['CASE_WORKER', 'ADMINISTRATOR']),
          requireMunicipalSuperuser,
        ],
        Component: CaseWorkersPage,
        loader: sessionLoader,
      },
      {
        path: routePaths.caseworkerMunicipality,
        middleware: [
          requireActors(['CASE_WORKER', 'ADMINISTRATOR']),
          requireMunicipalSuperuser,
        ],
        Component: CaseworkerMunicipalityPage,
        loader: sessionLoader,
      },
      {
        path: routePaths.updateMunicipality,
        middleware: [
          requireActors(['CASE_WORKER', 'ADMINISTRATOR']),
          requireMunicipalSuperuser,
        ],
        Component: CaseworkerMunicipalityPage,
        loader: sessionLoader,
      },
      {
        path: routePaths.createBusinessApplicant,
        middleware: [requireActors(['APPLICANT', 'ADMINISTRATOR'])],
        Component: BusinessApplicantPage,
        loader: sessionLoader,
      },
      {
        path: routePaths.createPrivateApplicant,
        middleware: [requireActors(['APPLICANT', 'ADMINISTRATOR'])],
        Component: PrivateApplicantPage,
        loader: sessionLoader,
      },
      {
        path: routePaths.reviewApplications,
        middleware: [requireActors(['CASE_WORKER'])],
        Component: ReviewApplicationsPage,
        loader: sessionLoader,
      },
      {
        path: routePaths.reviewApplication,
        middleware: [requireActors(['CASE_WORKER'])],
        Component: ApplicationReviewPage,
        loader: sessionLoader,
      },
      {
        path: routePaths.reviewApplicationFeedback,
        middleware: [requireActors(['CASE_WORKER'])],
        Component: ApplicationFeedbackPage,
        loader: sessionLoader,
      },
      { path: '*', Component: NotFoundPage, loader: sessionLoader },
    ],
  },
] satisfies RouteObject[];
