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

// A municipal superuser is identified by employee number. Administrators select a municipality explicitly.
export type MunicipalityManager =
  | string
  | { administratorId: string; municipalityId: number };

export interface RolePolicy {
  actors: JwtClaims['actor'][];
  municipalSuperuser?: boolean;
}
