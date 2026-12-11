import { isAxiosError } from 'axios';
import { apiClient, getApiErrorCode } from './client.api.js';

interface CreateAdministratorInput {
  name: string;
  email: string;
}

/**
 * Sends a request to create an administrator.
 * @param input - The new administrator's details
 * @returns The created administrator's identifier
 */
export function createAdministrator(
  input: CreateAdministratorInput,
): Promise<{ uuid: string }> {
  return apiClient.post('/administrators', input);
}

/**
 * Reads the API failure and identifies any invalid administrator fields.
 * @param error - The rejected request error
 * @returns The request status, error code and fields the form can explain
 */
export function readAdministratorSaveError(error: unknown): {
  status?: number;
  code?: string;
  fields: (keyof CreateAdministratorInput)[];
} {
  if (!isAxiosError(error)) return { fields: [] };

  const body: unknown = error.response?.data;
  const fields: (keyof CreateAdministratorInput)[] = [];
  if (
    typeof body === 'object' &&
    body !== null &&
    'fields' in body &&
    Array.isArray(body.fields)
  ) {
    if (body.fields.includes('name')) fields.push('name');
    if (body.fields.includes('email')) fields.push('email');
  }

  return {
    status: error.response?.status ?? 503,
    code: getApiErrorCode(error),
    fields,
  };
}
