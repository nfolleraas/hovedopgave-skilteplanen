import type { Applicant } from '../types/applicant.types.js';

/**
 * Provides a placeholder result until applicant listing is implemented.
 *
 * @returns An empty applicant list.
 */
export async function getApplicants(): Promise<Applicant[]> {
  return [];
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
   *
   * @param status - HTTP status of the failed request.
   * @param fields - Field names associated with the failure.
   * @param options - Original cause for a failed connection.
   */
  constructor(
    status: number,
    fields: readonly string[],
    options?: ErrorOptions,
  ) {
    super('Profile request failed', options);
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
 * @param options - Fetch options for the profile request.
 * @returns The profile returned by the API.
 * @throws {ApplicantProfileError} If the API returns a failed HTTP status.
 */
async function requestProfile(options: RequestInit): Promise<ApplicantProfile> {
  let response: Response;
  try {
    response = await fetch('/api/applicants/profile', options);
  } catch (error) {
    if (error instanceof TypeError) {
      throw new ApplicantProfileError(503, [], { cause: error });
    }
    throw error;
  }
  if (!response.ok) {
    const error: unknown = await response.json().catch(() => null);
    const fields =
      typeof error === 'object' &&
      error !== null &&
      'fields' in error &&
      Array.isArray(error.fields)
        ? error.fields.filter(
            (field): field is string => typeof field === 'string',
          )
        : [];
    throw new ApplicantProfileError(response.status, fields);
  }
  return parseApplicantProfile(await response.json());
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
  return requestProfile({ signal });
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
  return requestProfile({
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
}
