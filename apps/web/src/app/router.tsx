import type { ComponentType } from 'react';
import { type LoaderFunction, replace } from 'react-router';
import CreateAdministratorPage from '../pages/admin-administrators-page';
import CreateMunicipalityPage from '../pages/admin-municipalities-page';
import ApplicationPage from '../pages/application-page';
import CreateRoadPermitPage from '../pages/application-page/create-road-permit';
import CaseWorkersPage from '../pages/case-workers-page';
import CaseworkerMunicipalityPage from '../pages/caseworker-municipality-page';
import BusinessApplicantPage from '../pages/create-applicant-page/business.js';
import PrivateApplicantPage from '../pages/create-applicant-page/private.js';
import HomePage from '../pages/home-page';
import LoginPage from '../pages/login-page';
import MessagesPage from '../pages/messages-page';
import ProfilePage from '../pages/profile-page/index.js';
import ReviewApplicationsPage from '../pages/review-applications-page';
import ApplicationReviewPage from '../pages/review-applications-page/application-review-page.js';

const caseworkerMunicipality = '/sagsbehandler/kommuner/:municipalityId';

export const routes = {
  home: '/',
  application: '/ansoegning',
  createRoadPermit: '/ansoegning/opret-vejtilladelse',
  messages: '/beskeder',
  profile: '/profil',
  login: '/login',
  createBusinessApplicant: '/opret-erhverv',
  createPrivateApplicant: '/opret-privat',
  createMunicipality: '/admin/kommuner/opret',
  createAdministrator: '/admin/brugere/opret',
  adminMunicipalities: '/admin/kommuner',
  caseworkerMunicipality,
  caseWorkerList: `${caseworkerMunicipality}/sagsbehandlere`,
  updateMunicipality: `${caseworkerMunicipality}/opdater`,
  reviewApplications: '/sagsbehandler/ansoegninger',
  reviewApplication: '/sagsbehandler/ansoegninger/:caseNumber',
} as const;

export const pages: Record<string, ComponentType> = {
  [routes.home]: HomePage,
  [routes.application]: ApplicationPage,
  [routes.createRoadPermit]: CreateRoadPermitPage,
  [routes.messages]: MessagesPage,
  [routes.profile]: ProfilePage,
  [routes.login]: LoginPage,
  [routes.createMunicipality]: CreateMunicipalityPage,
  [routes.createAdministrator]: CreateAdministratorPage,
  [routes.adminMunicipalities]: CreateMunicipalityPage,
  [routes.caseWorkerList]: CaseWorkersPage,
  [routes.caseworkerMunicipality]: CaseworkerMunicipalityPage,
  [routes.updateMunicipality]: CaseworkerMunicipalityPage,
  [routes.createBusinessApplicant]: BusinessApplicantPage,
  [routes.createPrivateApplicant]: PrivateApplicantPage,
  [routes.reviewApplications]: ReviewApplicationsPage,
  [routes.reviewApplication]: ApplicationReviewPage,
} as const;

/**
 * Redirects the former municipality overview route to the creation form.
 * @returns The replacement navigation response
 */
function redirectToCreateMunicipality(): Response {
  return replace(routes.createMunicipality);
}

export const pageLoaders: Partial<Record<string, LoaderFunction>> = {
  [routes.adminMunicipalities]: redirectToCreateMunicipality,
};
