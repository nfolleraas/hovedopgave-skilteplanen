import type {
  ApplicationFeedback,
  ApplicationSummary,
  FeedbackInput,
} from '../types/application-feedback.types.js';
import { apiClient } from './client.api.js';

/**
 * Fetches the submitted applications a caseworker can read.
 * @returns The submitted applications
 */
export function getSubmittedApplications(): Promise<ApplicationSummary[]> {
  return apiClient.get('/feedback/applications');
}

/**
 * Fetches a submitted application and the feedback on it.
 * @param applicationId - The case number of the application
 * @returns The application and its feedback
 */
export function getApplicationFeedback(
  applicationId: string,
): Promise<ApplicationFeedback> {
  const query = new URLSearchParams({ applicationId });
  return apiClient.get(`/feedback?${query}`);
}

/**
 * Sends all comments to the applicant in one request, which returns the
 * application to the applicant for changes.
 * @param applicationId - The case number of the application
 * @param comments - The comments to send
 * @returns The application with its new status and all of its feedback
 */
export function sendFeedback(
  applicationId: string,
  comments: FeedbackInput[],
): Promise<ApplicationFeedback> {
  return apiClient.post('/feedback', { applicationId, comments });
}
