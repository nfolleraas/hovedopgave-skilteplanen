import { ApplicationType, Status } from '../constants/domain-enums.js';
import { ActorRole } from '../pages/actors-page/actor.types.js';
import type {
  ApplicationDecision,
  ApplicationDecisionResult,
  ApplicationDetails,
  ReviewAddress,
  SubmittedApplication,
} from '../types/application-review.types.js';
import { apiClient } from './client.api.js';

/**
 * Checks that a response value is a record before reading its fields.
 * @param value - Response value to check
 * @returns Whether the value is a non-null object that is not an array
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Checks that a response value is a string or null.
 * @param value - Response value to check
 * @returns Whether the value is a string or null
 */
function isOptionalString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

/**
 * Checks that a response value is a date string the UI can format.
 * @param value - Response value to check
 * @returns Whether the value is a parseable date string
 */
function isDateString(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

/**
 * Checks that a response value is one of the allowed values.
 * @param value - Response value to check
 * @param allowed - The values the field may take
 * @returns Whether the value is one of the allowed values
 */
function isOneOf<T extends string>(
  value: unknown,
  allowed: readonly T[],
): value is T {
  return allowed.some((option) => option === value);
}

/**
 * Checks that a response value is an array whose items all pass a check.
 * @param value - Response value to check
 * @param isItem - The check for each item
 * @returns Whether the value is an array of valid items
 */
function isArrayOf<T>(
  value: unknown,
  isItem: (item: unknown) => item is T,
): value is T[] {
  return Array.isArray(value) && value.every((item) => isItem(item));
}

const applicationTypes = Object.values(ApplicationType);
const statuses = Object.values(Status);
const actorRoles = Object.values(ActorRole);
const contactAvailabilities = ['Day', 'Evening', 'Night', 'AllDay'] as const;
const documentTypes = ['SignPlan', 'Other'] as const;
const applicantTypes = ['Private', 'Business'] as const;

/**
 * Validates a row in the list of submitted applications.
 * @param value - Response value to validate
 * @returns Whether the value satisfies the list row shape
 */
function isSubmittedApplication(value: unknown): value is SubmittedApplication {
  return (
    isRecord(value) &&
    typeof value.caseNumber === 'string' &&
    typeof value.title === 'string' &&
    isOneOf(value.type, applicationTypes) &&
    isOneOf(value.status, statuses) &&
    (value.startDate === null || isDateString(value.startDate))
  );
}

/**
 * Validates a postal address in the review response.
 * @param value - Response value to validate
 * @returns Whether the value satisfies the address shape
 */
function isReviewAddress(value: unknown): value is ReviewAddress {
  return (
    isRecord(value) &&
    typeof value.street === 'string' &&
    typeof value.houseNumber === 'string' &&
    typeof value.postalCode === 'string' &&
    typeof value.city === 'string'
  );
}

/**
 * Validates a material in the permit section of the review response.
 * @param value - Response value to validate
 * @returns Whether the value satisfies the material shape
 */
function isReviewMaterial(
  value: unknown,
): value is NonNullable<ApplicationDetails['permit']>['materials'][number] {
  return (
    isRecord(value) &&
    typeof value.uuid === 'string' &&
    typeof value.type === 'string' &&
    typeof value.amount === 'number' &&
    Number.isFinite(value.amount) &&
    typeof value.description === 'string'
  );
}

/**
 * Validates the permit section of an application.
 * @param value - Response value to validate
 * @returns Whether the value is a valid permit or null
 */
function isReviewPermit(value: unknown): value is ApplicationDetails['permit'] {
  return (
    value === null ||
    (isRecord(value) &&
      isDateString(value.startDate) &&
      isDateString(value.endDate) &&
      typeof value.usage === 'string' &&
      isOptionalString(value.usageDescription) &&
      isArrayOf(value.materials, isReviewMaterial))
  );
}

/**
 * Validates an area in the review response.
 * @param value - Response value to validate
 * @returns Whether the value satisfies the area shape
 */
function isReviewArea(
  value: unknown,
): value is ApplicationDetails['areas'][number] {
  return (
    isRecord(value) &&
    typeof value.uuid === 'string' &&
    typeof value.roadName === 'string' &&
    isOptionalString(value.houseNumberFrom) &&
    isOptionalString(value.houseNumberTo) &&
    typeof value.postalCode === 'string' &&
    isOptionalString(value.city) &&
    isOptionalString(value.alternativeDescription)
  );
}

/**
 * Validates a traffic calming measure in the review response.
 * @param value - Response value to validate
 * @returns Whether the value satisfies the measure shape
 */
function isReviewMeasure(
  value: unknown,
): value is ApplicationDetails['trafficCalmingMeasures'][number] {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.type === 'string' &&
    typeof value.protectionLevel === 'string' &&
    typeof value.scope === 'string' &&
    typeof value.description === 'string'
  );
}

/**
 * Validates a contact person of an actor in the review response.
 * @param value - Response value to validate
 * @returns Whether the value satisfies the contact person shape
 */
function isReviewContactPerson(
  value: unknown,
): value is ApplicationDetails['actors'][number]['contactPersons'][number] {
  return (
    isRecord(value) &&
    typeof value.uuid === 'string' &&
    typeof value.name === 'string' &&
    isOneOf(value.availability, contactAvailabilities) &&
    typeof value.phoneNumber === 'string' &&
    typeof value.email === 'string'
  );
}

/**
 * Validates an actor and its contact persons in the review response.
 * @param value - Response value to validate
 * @returns Whether the value satisfies the actor shape
 */
function isReviewActor(
  value: unknown,
): value is ApplicationDetails['actors'][number] {
  return (
    isRecord(value) &&
    typeof value.uuid === 'string' &&
    typeof value.name === 'string' &&
    isOneOf(value.role, actorRoles) &&
    typeof value.phoneNumber === 'string' &&
    typeof value.email === 'string' &&
    isOptionalString(value.cvrNumber) &&
    isOptionalString(value.department) &&
    isReviewAddress(value.address) &&
    isArrayOf(value.contactPersons, isReviewContactPerson)
  );
}

/**
 * Validates a document in the review response.
 * @param value - Response value to validate
 * @returns Whether the value satisfies the document shape
 */
function isReviewDocument(
  value: unknown,
): value is ApplicationDetails['documents'][number] {
  return (
    isRecord(value) &&
    typeof value.uuid === 'string' &&
    typeof value.name === 'string' &&
    isOneOf(value.documentType, documentTypes) &&
    typeof value.url === 'string' &&
    isDateString(value.date)
  );
}

/**
 * Validates the applicant section of an application.
 * @param value - Response value to validate
 * @returns Whether the value is a valid applicant or null
 */
function isReviewApplicant(
  value: unknown,
): value is ApplicationDetails['applicant'] {
  return (
    value === null ||
    (isRecord(value) &&
      typeof value.name === 'string' &&
      isOneOf(value.type, applicantTypes) &&
      typeof value.phoneNumber === 'string' &&
      typeof value.email === 'string' &&
      isOptionalString(value.cvrNumber) &&
      (value.address === null || isReviewAddress(value.address)))
  );
}

/**
 * Validates the full review response for the requested application.
 * @param value - Response value to validate
 * @param caseNumber - The requested case number
 * @returns Whether the value describes the requested application
 */
function isApplicationDetails(
  value: unknown,
  caseNumber: string,
): value is ApplicationDetails {
  return (
    isRecord(value) &&
    value.caseNumber === caseNumber &&
    typeof value.title === 'string' &&
    isOneOf(value.type, applicationTypes) &&
    isOneOf(value.status, statuses) &&
    isOptionalString(value.municipalityName) &&
    isArrayOf(
      value.trafficChanges,
      (change): change is string => typeof change === 'string',
    ) &&
    isOptionalString(value.accessWays) &&
    isReviewPermit(value.permit) &&
    isArrayOf(value.areas, isReviewArea) &&
    isArrayOf(value.trafficCalmingMeasures, isReviewMeasure) &&
    isArrayOf(value.actors, isReviewActor) &&
    isArrayOf(value.documents, isReviewDocument) &&
    isReviewApplicant(value.applicant)
  );
}

/**
 * Lists the applications in the caseworker's overview: those awaiting a
 * decision (InProgress) and those already approved or rejected.
 * @param signal - Optional signal to cancel the request
 * @returns The validated applications
 */
export async function getSubmittedApplications(
  signal?: AbortSignal,
): Promise<SubmittedApplication[]> {
  const data = await apiClient.get<unknown>('/applications', signal);
  if (!isArrayOf(data, isSubmittedApplication)) {
    throw new Error('Serveren returnerede en ugyldig ansøgningsliste.');
  }
  return data;
}

/**
 * Loads one submitted application for review.
 * @param caseNumber - The application's case number
 * @param signal - Optional signal to cancel the request
 * @returns The validated application details
 */
export async function getApplicationDetails(
  caseNumber: string,
  signal?: AbortSignal,
): Promise<ApplicationDetails> {
  const data = await apiClient.get<unknown>(
    `/applications/${encodeURIComponent(caseNumber)}`,
    signal,
  );
  if (!isApplicationDetails(data, caseNumber)) {
    throw new Error('Serveren returnerede ugyldige ansøgningsoplysninger.');
  }
  return data;
}

/**
 * Approves or rejects a submitted application.
 * @param caseNumber - The application's case number
 * @param decision - Whether to approve or reject
 * @returns The application's new status, validated against the decision
 */
export async function decideApplication(
  caseNumber: string,
  decision: ApplicationDecision,
): Promise<ApplicationDecisionResult> {
  const data = await apiClient.post<unknown>(
    `/applications/${encodeURIComponent(caseNumber)}/${decision}`,
    {},
  );
  const expectedStatus =
    decision === 'approve' ? Status.Approved : Status.Rejected;
  if (
    !isRecord(data) ||
    data.caseNumber !== caseNumber ||
    data.status !== expectedStatus
  ) {
    throw new Error('Serveren returnerede et ugyldigt svar på beslutningen.');
  }
  return { caseNumber, status: expectedStatus };
}
