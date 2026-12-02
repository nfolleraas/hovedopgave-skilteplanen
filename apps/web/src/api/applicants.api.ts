import { isAxiosError } from 'axios';
import type { VerifiedAddress } from './addresses.api.js';
import { apiClient } from './client.api.js';

const profilePath = '/applicants/profile';

export interface CreateApplicantInput {
  name: string;
  type: 'business' | 'private';
  phoneNumber: string;
  email: string;
  cvrNumber?: string;
  address: VerifiedAddress;
}

/**
 * Posts the applicant and validates the API's uniform acknowledgment.
 * @param data - Applicant details and the selected address
 * @returns A promise that resolves when the API acknowledges the request
 */
export async function createApplicant(
  data: CreateApplicantInput,
): Promise<void> {
  let result: unknown;
  try {
    result = await apiClient.post<unknown>('/applicants', data);
  } catch (error: unknown) {
    // Axios errors include the registration payload in their request config.
    if (isAxiosError(error) && error.response) {
      throw new Error(
        `Applicant registration failed (HTTP ${error.response.status})`,
      );
    }
    throw new Error('Applicant registration request could not be completed');
  }

  if (
    typeof result !== 'object' ||
    result === null ||
    !('status' in result) ||
    result.status !== 'received'
  ) {
    throw new Error('Invalid applicant registration response');
  }
}

export interface ApplicantProfileInput {
  name: string;
  email: string;
  phoneNumber: string;
}

export interface ApplicantProfile extends ApplicantProfileInput {
  type: 'Private' | 'Business';
  cvrNumber: string | null;
}

export class ApplicantProfileError extends Error {
  readonly status: number;
  readonly fields: readonly string[];

  /**
   * Creates a profile request error with any fields reported by the API.
   * @param status - HTTP status of the failed request
   * @param fields - Field names associated with the failure
   */
  constructor(status: number, fields: readonly string[]) {
    super('Profile request failed');
    this.status = status;
    this.fields = fields;
  }
}

/**
 * Validates the JSON returned by the applicant profile endpoint.
 * @param data - Untrusted JSON response.
 * @returns The profile fields accepted by the client.
 */
function parseApplicantProfile(data: unknown): ApplicantProfile {
  if (
    typeof data !== 'object' ||
    data === null ||
    !('name' in data) ||
    typeof data.name !== 'string' ||
    !('email' in data) ||
    typeof data.email !== 'string' ||
    !('phoneNumber' in data) ||
    typeof data.phoneNumber !== 'string' ||
    !('type' in data) ||
    (data.type !== 'Private' && data.type !== 'Business') ||
    !('cvrNumber' in data) ||
    (data.cvrNumber !== null && typeof data.cvrNumber !== 'string')
  ) {
    throw new Error('Invalid applicant profile response');
  }

  const { name, email, phoneNumber, type, cvrNumber } = data;
  return { name, email, phoneNumber, type, cvrNumber };
}

/**
 * Sends a profile request and exposes field errors from failed responses.
 *
 * @param request - Shared API client operation
 * @returns The validated profile returned by the API
 * @throws {ApplicantProfileError} If the API request fails
 */
async function requestProfile(
  request: () => Promise<unknown>,
): Promise<ApplicantProfile> {
  let profile: unknown;
  try {
    profile = await request();
  } catch (error: unknown) {
    if (!isAxiosError(error) || error.code === 'ERR_CANCELED') throw error;

    const data: unknown = error.response?.data;
    const fields =
      typeof data === 'object' &&
      data !== null &&
      'fields' in data &&
      Array.isArray(data.fields)
        ? data.fields.filter(
            (field): field is string => typeof field === 'string',
          )
        : [];
    throw new ApplicantProfileError(error.response?.status ?? 503, fields);
  }
  return parseApplicantProfile(profile);
}

/**
 * Fetches the configured development profile.
 *
 * @param signal - Signal used to cancel the request.
 * @returns The editable applicant profile.
 */
export function getApplicantProfile(
  signal: AbortSignal,
): Promise<ApplicantProfile> {
  return requestProfile(() => apiClient.get<unknown>(profilePath, signal));
}

/**
 * Sends the editable profile fields to the API.
 *
 * @param data - Editable profile fields.
 * @returns The saved profile fields.
 */
export function updateApplicantProfile(
  data: ApplicantProfileInput,
): Promise<ApplicantProfile> {
  return requestProfile(() => apiClient.patch<unknown>(profilePath, data));
}
