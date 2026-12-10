import type {
  ApplicationDecision,
  ApplicationDecisionResult,
  ApplicationDetails,
  SubmittedApplication,
} from '../types/application-review.types.js';
import { apiClient } from './client.api.js';

/**
 * Lists the submitted applications that wait for a decision.
 * @param signal - Optional signal to cancel the request
 * @returns The submitted applications
 */
export function getSubmittedApplications(
  signal?: AbortSignal,
): Promise<SubmittedApplication[]> {
  return apiClient.get('/applications', signal);
}

/**
 * Loads one submitted application for review.
 * @param caseNumber - The application's case number
 * @param signal - Optional signal to cancel the request
 * @returns The application details
 */
export function getApplicationDetails(
  caseNumber: string,
  signal?: AbortSignal,
): Promise<ApplicationDetails> {
  return apiClient.get(
    `/applications/${encodeURIComponent(caseNumber)}`,
    signal,
  );
}

/**
 * Approves or rejects a submitted application.
 * @param caseNumber - The application's case number
 * @param decision - Whether to approve or reject
 * @returns The application's new status
 */
export function decideApplication(
  caseNumber: string,
  decision: ApplicationDecision,
): Promise<ApplicationDecisionResult> {
  return apiClient.post(
    `/applications/${encodeURIComponent(caseNumber)}/${decision}`,
    {},
  );
}
