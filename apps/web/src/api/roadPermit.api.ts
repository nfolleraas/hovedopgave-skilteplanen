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

/** Loads the application drafts shown on the development overview. */
export function listApplicationDrafts() {
  return apiClient.get<ApplicationDraftSummary[]>('/road-permit/drafts');
}

/**
 * Loads the usage values supported by the road permit API.
 * @param roadPermitType - The category of the current draft
 * @returns The available Prisma usage identifiers
 */
export function getRoadPermitUsageTypes(
  roadPermitType: 'roadPermit' | 'roadPermitEvent',
) {
  return apiClient.get<string[]>(
    `/road-permit/usage-types?roadPermitType=${roadPermitType}`,
  );
}

/** Loads the material types supported by the road-permit API. */
export function getRoadPermitMaterialTypes() {
  return apiClient.get<string[]>('/road-permit/material-types');
}

export function getRoadPermitTrafficChanges() {
  return apiClient.get<string[]>('/road-permit/traffic-changes');
}

/** Creates an empty application with Draft status. */
export function createRoadPermitDraft() {
  return apiClient.post<{ caseNumber: string }>('/road-permit', {});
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
