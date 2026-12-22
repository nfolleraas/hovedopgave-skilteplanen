export type AuthSession = {
  subject: string;
} & (
  | {
      actor: 'CASE_WORKER';
      tokenUse: 'ACCESS';
      municipalityId: number;
    }
  | {
      actor: 'APPLICANT' | 'ADMINISTRATOR';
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
