import { generatePath } from 'react-router';
import type { AuthSession } from '../types/auth.types.js';

export const protectedRouteId = 'protected';

const caseworkerMunicipality = '/sagsbehandler/kommuner/:municipalityId';

export const routePaths = {
  home: '/',
  application: '/ansoegning',
  applicationOverview: '/ansoegninger',
  applicationDetails: '/ansoegninger/vis',
  createRoadPermit: '/ansoegning/opret-vejtilladelse',
  profile: '/profil',
  login: '/login',
  createBusinessApplicant: '/opret-erhverv',
  createPrivateApplicant: '/opret-privat',
  createMunicipality: '/admin/kommuner/opret',
  createAdministrator: '/admin/brugere/opret',
  adminDashboard: '/admin',
  adminAdministrators: '/admin/administratorer',
  adminCaseworkers: '/admin/sagsbehandlere',
  adminMunicipalities: '/admin/kommuner',
  caseworkerMunicipality,
  dashboard: `${caseworkerMunicipality}/dashboard`,
  caseWorkerList: `${caseworkerMunicipality}/sagsbehandlere`,
  updateMunicipality: `${caseworkerMunicipality}/opdater`,
  reviewApplications: '/sagsbehandler/ansoegninger',
  reviewApplication: '/sagsbehandler/ansoegninger/:caseNumber',
  reviewApplicationFeedback: '/sagsbehandler/ansoegninger/:caseNumber/feedback',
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
    ? routePaths.createPrivateApplicant
    : routePaths.createBusinessApplicant;
}

/**
 * Resolves the dashboard from the verified account, independently of the URL.
 * @param session - The current session, if the protected route is active.
 * @returns The municipal dashboard for caseworkers or the platform homepage.
 */
export function dashboardPath(session: AuthSession | undefined): string {
  return session?.actor === 'CASE_WORKER'
    ? generatePath(routePaths.dashboard, {
        municipalityId: String(session.municipalityId),
      })
    : routePaths.home;
}
