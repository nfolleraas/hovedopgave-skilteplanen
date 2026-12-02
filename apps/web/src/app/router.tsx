import type { ComponentType } from 'react';
import ApplicationPage from '../pages/application-page';
import CreateRoadPermitPage from '../pages/application-page/create-road-permit';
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
  [routes.createBusinessApplicant]: BusinessApplicantPage,
  [routes.createPrivateApplicant]: PrivateApplicantPage,
} as const;
