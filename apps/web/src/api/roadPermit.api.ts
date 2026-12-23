import { isAxiosError } from 'axios';
import type {
  RoadPermitApplication,
  RoadPermitDraft,
  RoadPermitDraftSnapshot,
} from '../pages/application-page/create-road-permit/RoadPermitApplication.types';
import type { ApplicationType } from '../types/application.types';
import { apiClient } from './client.api';

export type ApplicationDraftSummary = {
  caseNumber: string;
  title: string;
  canResume: boolean;
};

/**
 * Checks that an API value is a supported application type.
 * @param value - Untrusted application type returned by the API
 * @returns Whether the value is a supported application type
 */
function isApplicationType(value: unknown): value is ApplicationType {
  return (
    value === 'ExcavationPermit' ||
    value === 'RoadUsePermit' ||
    value === 'RoadUsePermitEvent'
  );
}

/** Loads the application drafts accessible to the current session. */
export function listApplicationDrafts() {
  return apiClient.get<ApplicationDraftSummary[]>('/road-permit/drafts');
}

/**
 * Loads the usage values supported by the road permit API.
 * @param roadPermitType - The category of the current draft
 * @returns The available Prisma usage identifiers
 */
export async function getRoadPermitUsageTypes(
  roadPermitType: 'roadPermit' | 'roadPermitEvent',
): Promise<string[]> {
  const values = await apiClient.get<unknown>(
    `/road-permit/usage-types?roadPermitType=${roadPermitType}`,
  );
  if (!Array.isArray(values) || !values.every(isNonBlank)) {
    throw new Error('Invalid usage list from /road-permit/usage-types.');
  }
  return values;
}

/** Loads the material types supported by the road-permit API. */
export function getRoadPermitMaterialTypes() {
  return apiClient.get<string[]>('/road-permit/material-types');
}

export function getRoadPermitTrafficChanges() {
  return apiClient.get<string[]>('/road-permit/traffic-changes');
}

export type ApplicantChoice = { uuid: string; name: string; email: string };

/**
 * Checks that a required response field contains text.
 * @param value - The field returned by the API.
 * @returns Whether the field is a non-blank string.
 */
function isNonBlank(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Checks the fields used to identify and display a draft applicant.
 * @param value - An untrusted entry in the applicant list.
 * @returns Whether the entry can be displayed and selected.
 */
function isApplicantChoice(value: unknown): value is ApplicantChoice {
  return (
    typeof value === 'object' &&
    value !== null &&
    'uuid' in value &&
    isNonBlank(value.uuid) &&
    'name' in value &&
    isNonBlank(value.name) &&
    'email' in value &&
    isNonBlank(value.email)
  );
}

/**
 * Loads the active applicants available to an administrator.
 * @returns The applicant choices for a new draft.
 */
export async function listDraftApplicants(): Promise<ApplicantChoice[]> {
  const choices = await apiClient.get<unknown>('/road-permit/applicants');
  if (!Array.isArray(choices) || !choices.every(isApplicantChoice)) {
    throw new Error(
      'Invalid draft applicant list from /road-permit/applicants.',
    );
  }
  return choices;
}

/**
 * Creates an empty application with Draft status.
 * @param applicantId - The administrator's selection, omitted for applicants.
 * @returns The new draft's case number.
 */
export async function createRoadPermitDraft(
  applicantId?: string,
): Promise<{ caseNumber: string }> {
  const draft = await apiClient.post<unknown>(
    '/road-permit',
    applicantId ? { applicantId } : {},
  );
  if (
    typeof draft !== 'object' ||
    draft === null ||
    !('caseNumber' in draft) ||
    !isNonBlank(draft.caseNumber)
  ) {
    throw new Error('Invalid draft case number from /road-permit.');
  }
  return { caseNumber: draft.caseNumber };
}

/** Restores the saved values for this case number. */
export async function getRoadPermitDraft(caseNumber: string) {
  try {
    const response = await apiClient.get<{
      type: unknown;
      roadPermitDraft: RoadPermitDraftSnapshot;
    }>(`/road-permit/${encodeURIComponent(caseNumber)}`);
    if (!isApplicationType(response.type)) {
      throw new Error('Serveren returnerede en ugyldig ansøgningstype.');
    }
    return {
      status: 'loaded',
      applicationType: response.type,
      draft: response.roadPermitDraft,
    } as const;
  } catch (error) {
    if (isAxiosError(error)) {
      switch (error.response?.status) {
        case 404:
          return { status: 'notFound' } as const;
        case 422:
          return { status: 'invalid' } as const;
        case 503:
          return { status: 'serviceUnavailable' } as const;
      }
    }
    throw error;
  }
}

/** Saves the current form, including unfinished material edits. */
export async function saveRoadPermitDraft(
  caseNumber: string,
  draft: RoadPermitDraft,
) {
  await apiClient.patch(
    `/road-permit/${encodeURIComponent(caseNumber)}`,
    draft,
  );
}

/** Submits the completed application against its existing case number. */
export async function submitRoadPermitApplication(
  caseNumber: string,
  application: RoadPermitApplication,
) {
  await apiClient.post(
    `/road-permit/${encodeURIComponent(caseNumber)}/submit`,
    application,
  );
}
