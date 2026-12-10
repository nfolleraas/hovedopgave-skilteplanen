import { Status } from '../../../generated/prisma/enums.js';

/** The two outcomes a caseworker can register (UC-008 step 6 and A1). */
export type ApplicationDecision =
  | typeof Status.Approved
  | typeof Status.Rejected;

/** A submitted application waits for a decision while it is InProgress. */
export const decidableStatus = Status.InProgress;

/**
 * The statuses on the caseworker's overview: applications waiting for a
 * decision and those already approved or rejected.
 */
export const reviewListStatuses: readonly Status[] = [
  Status.InProgress,
  Status.Approved,
  Status.Rejected,
];

/**
 * Checks whether a caseworker can approve or reject the application.
 * @param status - The application's current status
 * @returns Whether the application is waiting for a decision
 */
export function canDecideApplication(status: Status): boolean {
  return status === decidableStatus;
}

/**
 * Checks whether a caseworker can see the application. Drafts belong to the
 * applicant until they are submitted (UC-008 F1).
 * @param status - The application's current status
 * @returns Whether the application has been submitted
 */
export function isVisibleToCaseWorker(status: Status): boolean {
  return status !== Status.Draft;
}

/**
 * Names the audit-log action for a decision (UC-008 step 10 and A1 step 5).
 * @param decision - The registered decision
 * @returns The audit-log action
 */
export function getDecisionAuditAction(decision: ApplicationDecision): string {
  return decision === Status.Approved
    ? 'application.approved'
    : 'application.rejected';
}
