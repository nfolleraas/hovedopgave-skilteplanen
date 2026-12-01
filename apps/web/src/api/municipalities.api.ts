import type {
  CreateMunicipality,
  Municipality as MunicipalityDetails,
  UpdateMunicipality,
} from '../types/municipality.types.js';
import { apiClient } from './client.api';

const API_URL = '/api/municipalities';
const validationCodes = [
  'invalidName',
  'nameInUse',
  'invalidRegion',
  'invalidEmail',
  'invalidPhoneNumber',
  'invalidAddress',
  'invalidPostalCode',
  'emailInUse',
  'phoneNumberInUse',
] as const;

/** Identifies a municipality validation error the form can translate. */
export class MunicipalityValidationError extends Error {
  readonly code: (typeof validationCodes)[number];

  /**
   * Stores the API validation code for translation by the form.
   * @param code - The field error reported by the API.
   */
  constructor(code: (typeof validationCodes)[number]) {
    super(code);
    this.code = code;
  }
}

/**
 * Checks the fields returned by the municipality list endpoint.
 * @param value - Untrusted API value.
 * @returns Whether the value can be used as a municipality choice.
 */
function isMunicipality(value: unknown): value is Municipality {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof value.id === 'number' &&
    Number.isInteger(value.id) &&
    value.id > 0 &&
    'name' in value &&
    typeof value.name === 'string'
  );
}

/**
 * Checks the details and nested address returned by the API.
 * @param value - Untrusted API value.
 * @returns Whether the value contains the expected municipality details.
 */
function isMunicipalityDetails(value: unknown): value is MunicipalityDetails {
  if (
    !isMunicipality(value) ||
    !('region' in value) ||
    typeof value.region !== 'string' ||
    !('email' in value) ||
    typeof value.email !== 'string' ||
    !('phoneNumber' in value) ||
    typeof value.phoneNumber !== 'string' ||
    !('addressId' in value) ||
    typeof value.addressId !== 'string' ||
    !('address' in value) ||
    typeof value.address !== 'object' ||
    value.address === null
  ) {
    return false;
  }

  const { address } = value;
  return (
    'uuid' in address &&
    typeof address.uuid === 'string' &&
    'street' in address &&
    typeof address.street === 'string' &&
    'houseNumber' in address &&
    typeof address.houseNumber === 'string' &&
    'postalCode' in address &&
    typeof address.postalCode === 'string' &&
    'city' in address &&
    typeof address.city === 'string'
  );
}

/**
 * Parses and validates a successful municipality detail response.
 * @param response - Response from the municipality API.
 * @returns The validated municipality and address.
 */
async function readMunicipalityDetails(
  response: Response,
): Promise<MunicipalityDetails> {
  let value: unknown;
  try {
    value = await response.json();
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new MunicipalityRequestError('invalidResponse', { cause: error });
    }
    throw error;
  }
  if (!isMunicipalityDetails(value)) {
    throw new MunicipalityRequestError('invalidResponse');
  }
  return value;
}

/**
 * Fetches a municipality and its address for display in the form. An abort
 * signal lets the caller cancel the request when leaving the page.
 *
 * @param id - Identifier of the requested municipality.
 * @param signal - Optional signal to cancel the request.
 * @returns The validated municipality and address.
 * @throws Error if the request fails or the response is invalid.
 */
export async function getMunicipality(
  id: number,
  signal?: AbortSignal,
): Promise<MunicipalityDetails> {
  const response = await requestMunicipality(`${API_URL}/${id}`, { signal });

  if (!response.ok) {
    checkMunicipalityAvailability(response);
    throw new Error('Municipality load failed');
  }

  return readMunicipalityDetails(response);
}

/**
 * Sends the municipality name, region, contact details, and address to the
 * creation endpoint.
 *
 * @param data - Validated form values for the new municipality.
 * @returns The municipality saved by the API.
 */
export async function createMunicipality(
  data: CreateMunicipality,
): Promise<MunicipalityDetails> {
  const response = await requestMunicipality(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });

  return readMunicipalitySave(response);
}

/**
 * Sends the address, phone number, and email address to the municipality
 * update endpoint.
 *
 * @param id - Identifier of the municipality to update.
 * @param data - The edited contact details and address.
 * @returns The saved municipality details for display in the form.
 */
export async function updateMunicipality(
  id: number,
  data: UpdateMunicipality,
): Promise<MunicipalityDetails> {
  const response = await requestMunicipality(`${API_URL}/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });

  return readMunicipalitySave(response);
}

/** Identifies municipality request failures the UI can explain. */
export class MunicipalityRequestError extends Error {
  readonly code: 'connection' | 'notFound' | 'invalidResponse';

  /**
   * Records why the request could not be completed.
   * @param code - The reason for the failure.
   * @param options - The original cause when the browser could not connect.
   */
  constructor(code: MunicipalityRequestError['code'], options?: ErrorOptions) {
    super(code, options);
    this.code = code;
  }
}

/**
 * Sends a municipality request and preserves the cause of browser network errors.
 * @param url - Municipality endpoint.
 * @param options - Request method, headers and body.
 * @returns The API response.
 */
async function requestMunicipality(
  url: string,
  options: RequestInit,
): Promise<Response> {
  try {
    return await fetch(url, options);
  } catch (error) {
    if (error instanceof TypeError) {
      throw new MunicipalityRequestError('connection', { cause: error });
    }
    throw error;
  }
}

/**
 * Reports when the API cannot be reached or the municipality cannot be found.
 * @param response - The failed response from the municipality API.
 */
function checkMunicipalityAvailability(response: Response): void {
  if ([502, 503, 504].includes(response.status)) {
    throw new MunicipalityRequestError('connection');
  }
  if (response.status === 404) throw new MunicipalityRequestError('notFound');
}

/**
 * Translates known save failures while leaving unexpected failures generic.
 * @param response - Response from creating or updating a municipality.
 * @returns The saved municipality.
 */
async function readMunicipalitySave(
  response: Response,
): Promise<MunicipalityDetails> {
  if (response.ok) return readMunicipalityDetails(response);
  checkMunicipalityAvailability(response);

  if (response.status === 400 || response.status === 409) {
    const body: unknown = await response.json().catch(() => null);
    if (typeof body === 'object' && body !== null && 'code' in body) {
      const code = validationCodes.find((candidate) => candidate === body.code);
      if (code) throw new MunicipalityValidationError(code);
    }
  }

  throw new Error('Municipality save failed');
}

export type Municipality = {
  id: number;
  name: string;
};

/**
 * Loads the municipality choices from the API.
 * @returns The validated list of municipality choices.
 */
export async function getMunicipalities(): Promise<Municipality[]> {
  const values = await apiClient.get<unknown>('/municipalities');
  if (!Array.isArray(values) || !values.every(isMunicipality)) {
    throw new Error('Invalid municipality list in API response');
  }
  return values;
}
