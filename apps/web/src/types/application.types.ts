import type { ApplicationType, Status } from './prisma-enums.js';

/** What the contacts step needs to know about the application. */
export interface WizardApplication {
  caseNumber: string;
  type: ApplicationType;
  status: Status;
}
