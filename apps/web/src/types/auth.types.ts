export type AuthSession = {
  subject: string;
  actor: 'APPLICANT' | 'CASE_WORKER' | 'ADMINISTRATOR';
} & (
  | { tokenUse: 'ACCESS' }
  | { tokenUse: 'ONBOARDING'; applicantType: 'Private' | 'Business' }
);
