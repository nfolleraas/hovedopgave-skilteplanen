import type { JwtClaims } from './jwt/jwt.types.js';

export type CurrentAuthSession = {
  subject: string;
} & (
  | {
      actor: 'CASE_WORKER';
      tokenUse: 'ACCESS';
      municipalityId: number;
    }
  | {
      actor: 'APPLICANT' | 'ADMINISTRATOR';
      tokenUse: JwtClaims['tokenUse'];
      cvrNumber?: string;
      applicantType?: JwtClaims['applicantType'];
    }
);
