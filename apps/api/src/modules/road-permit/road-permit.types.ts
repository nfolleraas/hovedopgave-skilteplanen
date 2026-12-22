import type { Applicant } from '../../generated/prisma/client.js';

export type ApplicantChoice = Pick<Applicant, 'uuid' | 'name' | 'email'>;
