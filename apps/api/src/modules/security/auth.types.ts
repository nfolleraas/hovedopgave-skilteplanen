import type { JwtClaims } from './jwt/jwt.types.js';

export interface CurrentAuthSession {
  subject: string;
  cvrNumber?: string;
  actor: JwtClaims['actor'];
  tokenUse: JwtClaims['tokenUse'];
  applicantType?: JwtClaims['applicantType'];
}
