import type { JwtClaims } from '../jwt/jwt.types.js';

export type Principal =
  | { actor: 'APPLICANT'; subject: string }
  | {
      actor: 'CASE_WORKER';
      subject: string;
      municipalityId: number;
      isSuperUser: boolean;
    }
  | { actor: 'ADMINISTRATOR'; subject: string };

export interface RolePolicy {
  actors: JwtClaims['actor'][];
  municipalSuperuser?: boolean;
}
