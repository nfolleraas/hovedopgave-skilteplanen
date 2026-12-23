import type { ReactElement } from 'react';
import { Outlet, type RouteObject, useLoaderData } from 'react-router';
import AdministratorsPage from '../pages/Admin/pages/administrators';
import AdminCaseworkersPage from '../pages/Admin/pages/caseworkers';
import { AdminDashboard } from '../pages/Admin/pages/dashboard/index.js';
import MunicipalitiesPage from '../pages/Admin/pages/municipalities';
import ApplicationFeedbackPage from '../pages/application-feedback-page';
import ApplicationOverview from '../pages/application-overview';
import ApplicationDetails from '../pages/application-overview/details';
import ApplicationPage from '../pages/application-page';
import CreateRoadPermitPage from '../pages/application-page/create-road-permit';
import CaseWorkersPage from '../pages/case-workers-page';
import CaseworkerMunicipalityPage from '../pages/caseworker-municipality-page';
import BusinessApplicantPage from '../pages/create-applicant-page/business.js';
import PrivateApplicantPage from '../pages/create-applicant-page/private.js';
import DashboardPage from '../pages/dashboard-page';
import HomePage from '../pages/home-page';
import LoginPage from '../pages/login-page';
import ProfilePage from '../pages/profile-page/index.js';
import ReviewApplicationsPage from '../pages/review-applications-page';
import ApplicationReviewPage from '../pages/review-applications-page/application-review-page.js';
import type { AuthSession } from '../types/auth.types.js';
import { NotFoundPage } from './App.js';
import { protectedRouteId, routePaths } from './route-paths.js';
import {
  requireActors,
  requireMunicipalSuperuser,
  sessionLoader,
  sessionMiddleware,
} from './session-middleware.js';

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
    id: protectedRouteId,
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
        path: routePaths.applicationOverview,
        Component: ApplicationOverview,
        loader: sessionLoader,
      },
      {
        path: routePaths.applicationDetails,
        Component: ApplicationDetails,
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
        path: routePaths.adminDashboard,
        middleware: [requireActors(['ADMINISTRATOR'])],
        Component: AdminDashboard,
        loader: sessionLoader,
      },
      {
        path: routePaths.adminMunicipalities,
        middleware: [requireActors(['ADMINISTRATOR'])],
        Component: MunicipalitiesPage,
        loader: sessionLoader,
      },
      {
        path: routePaths.createMunicipality,
        middleware: [requireActors(['ADMINISTRATOR'])],
        Component: MunicipalitiesPage,
        loader: sessionLoader,
      },
      {
        path: routePaths.adminAdministrators,
        middleware: [requireActors(['ADMINISTRATOR'])],
        Component: AdministratorsPage,
        loader: sessionLoader,
      },
      {
        path: routePaths.createAdministrator,
        middleware: [requireActors(['ADMINISTRATOR'])],
        Component: AdministratorsPage,
        loader: sessionLoader,
      },
      {
        path: routePaths.adminCaseworkers,
        middleware: [requireActors(['ADMINISTRATOR'])],
        Component: AdminCaseworkersPage,
        loader: sessionLoader,
      },
      {
        path: routePaths.dashboard,
        middleware: [requireActors(['CASE_WORKER'])],
        Component: DashboardPage,
        loader: sessionLoader,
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
