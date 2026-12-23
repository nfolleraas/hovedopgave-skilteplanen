const caseworkerMunicipality = '/sagsbehandler/kommuner/:municipalityId';

export const routePaths = {
  home: '/',
  application: '/ansoegning',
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
