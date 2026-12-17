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

/** Loads the material types supported by the road-permit API. */
export function getRoadPermitMaterialTypes() {
  return apiClient.get<string[]>('/road-permit/material-types');
}

export function getRoadPermitTrafficChanges() {
  return apiClient.get<string[]>('/road-permit/traffic-changes');
}

export type ApplicantChoice = { uuid: string; name: string; email: string };

/**
 * Loads the active applicants available to an administrator.
 * @returns The applicant choices for a new draft.
 */
export function listDraftApplicants() {
  return apiClient.get<ApplicantChoice[]>('/road-permit/applicants');
}

/**
 * Creates an empty application with Draft status.
 * @param applicantId - The administrator's selection, omitted for applicants.
 * @returns The new draft's case number.
 */
export function createRoadPermitDraft(applicantId?: string) {
  return apiClient.post<{ caseNumber: string }>(
    '/road-permit',
    applicantId ? { applicantId } : {},
  );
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
