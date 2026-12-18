export const developmentApplicantId = 'c0d8a931-ff7c-4688-9fa3-e8133040ab4d';

/**
 * Resolves the shared development profile only in development mode.
 * TODO(auth): Replace development identity selection with the login branch.
 * @returns The configured or seeded applicant ID, otherwise undefined
 */
export function getDevelopmentApplicantId(): string | undefined {
  if (process.env.NODE_ENV !== 'development') return undefined;
  return process.env.DEV_PROFILE_APPLICANT_ID?.trim() || developmentApplicantId;
}
