import { ApplicationType, type Status } from '../constants/domain-enums.js';

export type { ApplicationType } from '../constants/domain-enums.js';

/**
 * The application types the system supports. The Prisma enum also has
 * RoadUsePermitEvent, but events are not part of the system, so the app only
 * uses these two.
 */
export const supportedApplicationTypes = [
  ApplicationType.ExcavationPermit,
  ApplicationType.RoadUsePermit,
] as const;

export type SupportedApplicationType =
  (typeof supportedApplicationTypes)[number];

/** What the contacts step needs to know about the application. */
export interface WizardApplication {
  caseNumber: string;
  type: ApplicationType;
  status: Status;
}
