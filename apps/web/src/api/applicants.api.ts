import { isAxiosError } from 'axios';
import type { VerifiedAddress } from './addresses.api.js';
import { apiClient } from './client.api.js';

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
