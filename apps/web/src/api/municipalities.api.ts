import type {
  CreateMunicipality,
  Municipality as MunicipalityDetails,
  UpdateMunicipality,
} from '../types/municipality.types.js';
import { apiClient } from './client.api';

const API_URL = '/api/municipalities';
const validationCodes = [
  'invalidName',
  'invalidRegion',
  'nameInUse',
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
   * Creates an error for a municipality validation code.
   * @param code - The code returned by the API
   * @returns Nothing
   */
  constructor(code: (typeof validationCodes)[number]) {
    super(code);
    this.code = code;
  }
}

/**
 * Checks whether a JSON value can be inspected for named properties.
 * @param value - The untrusted API response value
 * @returns Whether the value is a non-null record
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Checks the municipality and address fields supplied by the API.
 * @param value - The untrusted API response value
 * @param id - The requested municipality identifier
 * @returns Whether the response describes the requested municipality
 */
function isMunicipalityDetails(
  value: unknown,
  id?: number,
): value is MunicipalityDetails {
  if (
    !isRecord(value) ||
    typeof value.id !== 'number' ||
    !Number.isSafeInteger(value.id) ||
    value.id <= 0 ||
    (id !== undefined && value.id !== id) ||
    typeof value.name !== 'string' ||
    typeof value.region !== 'string' ||
    typeof value.email !== 'string' ||
    typeof value.phoneNumber !== 'string' ||
    typeof value.addressId !== 'string' ||
    !isRecord(value.address)
  ) {
    return false;
  }

  const { address } = value;
  return (
    typeof address.uuid === 'string' &&
    typeof address.street === 'string' &&
    typeof address.houseNumber === 'string' &&
    typeof address.postalCode === 'string' &&
    typeof address.city === 'string'
  );
}

/**
 * Reads and validates the municipality in a successful API response.
 * @param response - The response from the municipality API
 * @param id - The requested municipality identifier
 * @returns The validated municipality and address
 */
async function readMunicipality(
  response: Response,
  id: number,
): Promise<MunicipalityDetails> {
  const value: unknown = await response.json();
  if (!isMunicipalityDetails(value, id)) {
    throw new Error('Ugyldige kommuneoplysninger fra API’et');
  }
  return value;
}

/**
 * Fetches a municipality and its address for display in the form. An abort
 * signal lets the caller cancel the request when leaving the page.
 *
 * @param id - The municipality identifier
 * @param signal - An optional signal for cancelling the request
 * @returns The municipality and its address
 * @throws Error if the API responds with an error status.
 */
export async function getMunicipality(
  id: number,
  signal?: AbortSignal,
): Promise<MunicipalityDetails> {
  const response = await fetch(`${API_URL}/${id}`, { signal });

  if (!response.ok) {
    throw new Error('Kunne ikke hente kommunen');
  }

  return readMunicipality(response, id);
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
 * Sends changed contact and address fields to the municipality update endpoint.
 *
 * @param id - The municipality identifier
 * @param data - The updated contact details and address
 * @returns The saved municipality details for display in the form.
 */
export async function updateMunicipality(
  id: number,
  data: Partial<UpdateMunicipality>,
): Promise<MunicipalityDetails> {
  const response = await fetch(`${API_URL}/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    if (response.status === 400 || response.status === 409) {
      const body: unknown = await response.json().catch(
        /**
         * Treats an unreadable error response as a generic API failure.
         * @returns The absence of a readable error response
         */
        () => null,
      );

      if (isRecord(body)) {
        const code = validationCodes.find(
          /**
           * Matches the response code against the supported validation codes.
           * @param candidate - A supported validation code
           * @returns Whether the API returned this code
           */
          (candidate) => candidate === body.code,
        );
        if (code) throw new MunicipalityValidationError(code);
      }
    }

    throw new Error('Kunne ikke opdatere kommunen');
  }

  return readMunicipality(response, id);
}
/** Identifies municipality request failures the UI can explain. */
export class MunicipalityRequestError extends Error {
  readonly code: 'connection' | 'notFound' | 'invalidResponse';

  /**
   * Records why the request could not be completed.
   * @param code - The reason for the failure.
   * @param options - The original cause when the browser could not connect.
   * @returns Nothing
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
 * @returns Nothing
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
  if (response.ok) {
    try {
      const value: unknown = await response.json();
      if (isMunicipalityDetails(value)) return value;
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      throw new MunicipalityRequestError('invalidResponse', { cause: error });
    }
    throw new MunicipalityRequestError('invalidResponse');
  }
  checkMunicipalityAvailability(response);

  if (response.status === 400 || response.status === 409) {
    const body: unknown = await response.json().catch(
      /**
       * Allows generic handling when the error has no readable JSON.
       * @returns Null
       */
      () => null,
    );
    if (typeof body === 'object' && body !== null && 'code' in body) {
      const code = validationCodes.find(
        /**
         * Matches a supported code against the API response.
         * @param candidate - A supported validation code
         * @returns Whether the code matches
         */
        (candidate) => candidate === body.code,
      );
      if (code) throw new MunicipalityValidationError(code);
    }
  }

  throw new Error('Municipality save failed');
}

export type Municipality = Pick<MunicipalityDetails, 'id' | 'name'>;

/**
 * Loads the municipality choices for application forms.
 * @returns The response with the municipality choices
 */
export async function getMunicipalities() {
  return apiClient.get<Municipality[]>('/municipalities');
}
