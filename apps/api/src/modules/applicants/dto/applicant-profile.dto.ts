import type { ApplicantType } from '../../../generated/prisma/enums.js';

export interface ApplicantProfile {
  name: string;
  type: ApplicantType;
  email: string;
  phoneNumber: string;
  cvrNumber: string | null;
}
