import type { ComponentType } from 'react';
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
  caseworkerMunicipality,
  caseWorkerList: `${caseworkerMunicipality}/sagsbehandlere`,
  updateMunicipality: `${caseworkerMunicipality}/opdater`,
} as const;

/**
 * Resolves the registration route for a verified onboarding session.
 * @param applicantType - The type of applicant verified by MitID.
 * @returns The matching applicant registration route.
 */
export function applicantRegistrationPath(
  applicantType: 'Private' | 'Business',
): string {
  return applicantType === 'Private'
    ? routes.createPrivateApplicant
    : routes.createBusinessApplicant;
}

export const pages: Record<string, ComponentType> = {
  [routes.home]: HomePage,
  [routes.application]: ApplicationPage,
  [routes.createRoadPermit]: CreateRoadPermitPage,
  [routes.messages]: MessagesPage,
  [routes.profile]: ProfilePage,
  [routes.login]: LoginPage,
  [routes.caseWorkerList]: CaseWorkersPage,
  [routes.caseworkerMunicipality]: CaseworkerMunicipalityPage,
  [routes.updateMunicipality]: CaseworkerMunicipalityPage,
  [routes.createBusinessApplicant]: BusinessApplicantPage,
  [routes.createPrivateApplicant]: PrivateApplicantPage,
} as const;
