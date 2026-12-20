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
      applicantType: 'Private';
    }
  | {
      actor: 'APPLICANT';
      tokenUse: 'ONBOARDING';
      applicantType: 'Business';
      cvrNumber: string;
    }
);
