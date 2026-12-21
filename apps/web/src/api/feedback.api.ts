import { ApplicationType, Status } from '../constants/domain-enums.js';
import type { WizardApplication } from '../types/application.types.js';
import {
  type ApplicationFeedback,
  type ApplicationSummary,
  type Feedback,
  type FeedbackInput,
  type FeedbackMessage,
  feedbackCategories,
  type ReviewApplication,
} from '../types/application-feedback.types.js';
import { apiClient } from './client.api.js';

/**
 * Checks whether a JSON value can be inspected for named properties.
 * @param value - The untrusted API response value
 * @returns Whether the value is a non-null, non-array object
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const knownCategories: readonly unknown[] = feedbackCategories;

/**
 * Checks whether a JSON value is a string.
 * @param value - The untrusted API response value
 * @returns Whether the value is a string
 */
function isString(value: unknown): value is string {
  return typeof value === 'string';
}

/**
 * Checks whether a JSON value is a string or null.
 * @param value - The untrusted API response value
 * @returns Whether the value is a string or null
 */
function isStringOrNull(value: unknown): value is string | null {
  return value === null || isString(value);
}

/**
 * Checks whether a JSON value is an array of objects.
 * @param value - The untrusted API response value
 * @returns Whether every element is a non-null object
 */
function isRecordArray(value: unknown): value is Record<string, unknown>[] {
  return Array.isArray(value) && value.every(isRecord);
}

/**
 * Checks the case number, type and status every application has.
 * @param value - The untrusted API response value
 * @returns Whether the value has the shared application fields
 */
function isWizardApplication(
  value: Record<string, unknown>,
): value is Record<string, unknown> & WizardApplication {
  return (
    typeof value.caseNumber === 'string' &&
    Object.values<unknown>(ApplicationType).includes(value.type) &&
    Object.values<unknown>(Status).includes(value.status)
  );
}

/**
 * Checks an application in the caseworker's list.
 * @param value - The untrusted API response value
 * @returns Whether the value is an application summary
 */
function isApplicationSummary(value: unknown): value is ApplicationSummary {
  return (
    isRecord(value) &&
    isWizardApplication(value) &&
    typeof value.title === 'string' &&
    isStringOrNull(value.startDate)
  );
}

/**
 * Checks the usage period of a road use permit.
 * @param value - The untrusted API response value
 * @returns Whether the value is null or a usage period
 */
function isUsageDetails(
  value: unknown,
): value is ReviewApplication['usageDetails'] {
  return (
    value === null ||
    (isRecord(value) &&
      typeof value.usage === 'string' &&
      typeof value.startDate === 'string' &&
      typeof value.endDate === 'string')
  );
}

/**
 * Checks the road marking details of an application.
 * @param value - The untrusted API response value
 * @returns Whether the value has the road marking fields
 */
function isRoadMarking(
  value: unknown,
): value is ReviewApplication['roadMarking'] {
  return (
    isRecord(value) &&
    Array.isArray(value.trafficChanges) &&
    value.trafficChanges.every(isString) &&
    typeof value.accessWays === 'string' &&
    isRecordArray(value.trafficPrecautions)
  );
}

/**
 * Checks a submitted application with everything the caseworker reads.
 * @param value - The untrusted API response value
 * @returns Whether the value is a review application
 */
function isReviewApplication(value: unknown): value is ReviewApplication {
  return (
    isRecord(value) &&
    isWizardApplication(value) &&
    typeof value.title === 'string' &&
    isStringOrNull(value.municipalityName) &&
    isUsageDetails(value.usageDetails) &&
    isRecordArray(value.areas) &&
    isRecordArray(value.materials) &&
    isRecordArray(value.actors) &&
    isRoadMarking(value.roadMarking) &&
    isRecordArray(value.documents)
  );
}

/**
 * Checks a message written by a caseworker or an applicant.
 * @param value - The untrusted API response value
 * @returns Whether the value is a feedback message
 */
function isFeedbackMessage(value: unknown): value is FeedbackMessage {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    isStringOrNull(value.authorName) &&
    typeof value.message === 'string' &&
    typeof value.createdAt === 'string'
  );
}

/**
 * Checks a caseworker's comment and the replies to it.
 * @param value - The untrusted API response value
 * @returns Whether the value is a feedback comment
 */
function isFeedback(value: unknown): value is Feedback {
  return (
    isFeedbackMessage(value) &&
    isRecord(value) &&
    knownCategories.includes(value.category) &&
    isStringOrNull(value.itemId) &&
    Array.isArray(value.replies) &&
    value.replies.every(isFeedbackMessage)
  );
}

/**
 * Validates an application and its feedback received from the API.
 * @param value - The untrusted API response body
 * @returns The validated application and feedback
 * @throws Error if the body does not have the expected shape
 */
function toApplicationFeedback(value: unknown): ApplicationFeedback {
  if (
    !isRecord(value) ||
    !isReviewApplication(value.application) ||
    !Array.isArray(value.feedback) ||
    !value.feedback.every(isFeedback)
  ) {
    throw new Error('Invalid application feedback in API response');
  }
  return { application: value.application, feedback: value.feedback };
}

/**
 * Fetches the submitted applications a caseworker can read.
 * @returns The submitted applications
 * @throws Error if the response is not a list of applications
 */
export async function getSubmittedApplications(): Promise<
  ApplicationSummary[]
> {
  const applications = await apiClient.get<unknown>('/feedback/applications');
  if (
    !Array.isArray(applications) ||
    !applications.every(isApplicationSummary)
  ) {
    throw new Error('Invalid application list in API response');
  }
  return applications;
}

/**
 * Fetches a submitted application and the feedback on it.
 * @param applicationId - The case number of the application
 * @returns The application and its feedback
 * @throws Error if the response is not an application with feedback
 */
export async function getApplicationFeedback(
  applicationId: string,
): Promise<ApplicationFeedback> {
  const query = new URLSearchParams({ applicationId });
  return toApplicationFeedback(
    await apiClient.get<unknown>(`/feedback?${query}`),
  );
}

/**
 * Sends all comments to the applicant in one request, which returns the
 * application to the applicant for changes.
 * @param applicationId - The case number of the application
 * @param comments - The comments to send
 * @returns The application with its new status and all of its feedback
 * @throws Error if the response is not an application with feedback
 */
export async function sendFeedback(
  applicationId: string,
  comments: FeedbackInput[],
): Promise<ApplicationFeedback> {
  return toApplicationFeedback(
    await apiClient.post<unknown>('/feedback', { applicationId, comments }),
  );
}
