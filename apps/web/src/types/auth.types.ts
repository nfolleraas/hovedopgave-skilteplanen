export type AuthSession = {
  subject: string;
} & (
  | {
      actor: 'APPLICANT' | 'CASE_WORKER' | 'ADMINISTRATOR';
      tokenUse: 'ACCESS';
    }
  | {
      actor: 'APPLICANT';
      tokenUse: 'ONBOARDING';
      applicantType: 'Private' | 'Business';
    }
);
