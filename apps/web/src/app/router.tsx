import type { ComponentType } from 'react';
import { type LoaderFunction, replace } from 'react-router';
import AdminMunicipalitiesPage from '../pages/admin-municipalities-page';
import { loadAdminMunicipalities } from '../pages/admin-municipalities-page/admin-municipalities.loader.js';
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
  adminMunicipalities: '/admin/kommuner',
  caseworkerMunicipality,
  caseWorkerList: `${caseworkerMunicipality}/sagsbehandlere`,
  updateMunicipality: `${caseworkerMunicipality}/opdater`,
} as const;

export const pages: Record<string, ComponentType> = {
  [routes.home]: HomePage,
  [routes.application]: ApplicationPage,
  [routes.createRoadPermit]: CreateRoadPermitPage,
  [routes.messages]: MessagesPage,
  [routes.profile]: ProfilePage,
  [routes.login]: LoginPage,
  [routes.createMunicipality]: AdminMunicipalitiesPage,
  [routes.adminMunicipalities]: AdminMunicipalitiesPage,
  [routes.caseWorkerList]: CaseWorkersPage,
  [routes.caseworkerMunicipality]: CaseworkerMunicipalityPage,
  [routes.updateMunicipality]: CaseworkerMunicipalityPage,
  [routes.createBusinessApplicant]: BusinessApplicantPage,
  [routes.createPrivateApplicant]: PrivateApplicantPage,
} as const;

/**
 * Redirects old municipality-creation links to the combined admin page.
 * @returns The replacement navigation response
 */
function redirectToAdminMunicipalities(): Response {
  return replace(routes.adminMunicipalities);
}

export const pageLoaders: Partial<Record<string, LoaderFunction>> = {
  [routes.adminMunicipalities]: loadAdminMunicipalities,
  [routes.createMunicipality]: redirectToAdminMunicipalities,
};
