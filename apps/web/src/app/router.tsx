import type { ComponentType } from 'react';
import {
  caseWorkerListPath,
  caseworkerMunicipalityPath,
  updateMunicipalityPath,
} from '../components/layout/app-shell/case-worker-layout.js';
import ApplicationPage from '../pages/application-page';
import CreateRoadPermitPage from '../pages/application-page/create-road-permit';
import CaseWorkersPage from '../pages/case-workers-page';
import CaseworkerMunicipalityPage from '../pages/caseworker-municipality-page';
import ContactsPage from '../pages/contacts-page';
import BusinessApplicantPage from '../pages/create-applicant-page/business.js';
import PrivateApplicantPage from '../pages/create-applicant-page/private.js';
import HomePage from '../pages/home-page';
import LoginPage from '../pages/login-page';
import MessagesPage from '../pages/messages-page';
import ProfilePage from '../pages/profile-page/index.js';

export const routes = {
  home: '/',
  application: '/ansoegning',
  createRoadPermit: '/ansoegning/opret-vejtilladelse',
  contacts: '/kontaktpersoner',
  messages: '/beskeder',
  profile: '/profil',
  login: '/login',
  createBusinessApplicant: '/opret-erhverv',
  createPrivateApplicant: '/opret-privat',
} as const;

export const pages: Record<string, ComponentType> = {
  [routes.home]: HomePage,
  [routes.application]: ApplicationPage,
  [routes.createRoadPermit]: CreateRoadPermitPage,
  [routes.contacts]: ContactsPage,
  [routes.messages]: MessagesPage,
  [routes.profile]: ProfilePage,
  [routes.login]: LoginPage,
  [caseWorkerListPath]: CaseWorkersPage,
  [caseworkerMunicipalityPath]: CaseworkerMunicipalityPage,
  [updateMunicipalityPath]: CaseworkerMunicipalityPage,
  [routes.createBusinessApplicant]: BusinessApplicantPage,
  [routes.createPrivateApplicant]: PrivateApplicantPage,
} as const;
