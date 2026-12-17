import type {
  CaseWorker,
  CaseWorkerInput,
  CaseWorkerUpdateInput,
} from '../types/case-worker.types.js';

const apiUrl = '/api/case-workers';

/**
 * Selects the administrator's explicit municipality or the superuser's own scope.
 * @param municipalityId - The administrator's selected municipality, if applicable.
 * @returns The caseworker collection URL.
 */
function caseWorkerUrl(municipalityId?: number): string {
  return municipalityId === undefined
    ? apiUrl
    : `/api/municipalities/${municipalityId}/case-workers`;
}

const knownSaveErrors = [
  'duplicateEmployeeNumber',
  'duplicateEmail',
  'lastSuperUser',
  'superUserExists',
] as const;

type SaveErrorCode =
  | (typeof knownSaveErrors)[number]
  | 'saveForbidden'
  | 'saveNotFound'
  | 'saveUnavailable'
  | 'saveError'
  | 'updateSaveError';

export class CaseWorkerSaveError extends Error {
  readonly code: SaveErrorCode;

  /**
   * Creates an error for the UI message identified by code.
   * @param code - The translated save-error identifier
   * @returns Nothing
   */
  constructor(code: SaveErrorCode) {
    super(code);
    this.code = code;
  }
}

/**
 * Checks whether a JSON value contains the complete public caseworker shape.
 * @param value - Untrusted API response value.
 * @returns Whether the value can be used as a caseworker.
 */
function isCaseWorker(value: unknown): value is CaseWorker {
  if (typeof value !== 'object' || value === null) return false;

  return (
    (!('identityManaged' in value) ||
      typeof value.identityManaged === 'boolean') &&
    'employeeNumber' in value &&
    typeof value.employeeNumber === 'string' &&
    'name' in value &&
    typeof value.name === 'string' &&
    'email' in value &&
    typeof value.email === 'string' &&
    'phoneNumber' in value &&
    typeof value.phoneNumber === 'string' &&
    'isSuperUser' in value &&
    typeof value.isSuperUser === 'boolean' &&
    'municipalityId' in value &&
    typeof value.municipalityId === 'number' &&
    Number.isInteger(value.municipalityId) &&
    value.municipalityId > 0
  );
}

/**
 * Validates a saved caseworker or translates the API error for the form.
 * @param response - Response from the create or update endpoint.
 * @param fallback - Message code for an unrecognized API error.
 * @returns The validated caseworker.
 */
async function readSavedCaseWorker(
  response: Response,
  fallback: 'saveError' | 'updateSaveError',
): Promise<CaseWorker> {
  if (response.ok) {
    const worker: unknown = await response.json();
    if (!isCaseWorker(worker)) {
      throw new Error('Invalid caseworker in save response');
    }
    return worker;
  }

  const body: unknown = await response.json().catch(
    /**
     * Allows status-based error handling when the response has no usable JSON.
     * @returns Null
     */
    () => null,
  );
  if (typeof body === 'object' && body !== null && 'code' in body) {
    for (const code of knownSaveErrors) {
      if (body.code === code) throw new CaseWorkerSaveError(code);
    }
  }

  switch (response.status) {
    case 403:
      throw new CaseWorkerSaveError('saveForbidden');
    case 404:
      throw new CaseWorkerSaveError('saveNotFound');
    case 503:
      throw new CaseWorkerSaveError('saveUnavailable');
    default:
      throw new CaseWorkerSaveError(fallback);
  }
}

/**
 * Loads the caseworkers available to the current manager.
 * @param administratorMunicipalityId - The municipality selected by an administrator.
 * @param signal - An optional signal for cancelling the request
 * @returns The available caseworkers
 */
export async function getCaseWorkers(
  signal: AbortSignal,
  administratorMunicipalityId?: number,
): Promise<CaseWorker[]> {
  const response = await fetch(caseWorkerUrl(administratorMunicipalityId), {
    signal,
  });
  if (!response.ok) throw new Error('Could not load caseworkers');
  const workers: unknown = await response.json();
  if (!Array.isArray(workers) || !workers.every(isCaseWorker)) {
    throw new Error('Invalid caseworker list in API response');
  }
  return workers;
}

/**
 * Creates a caseworker and reports the reason if the API rejects the save.
 * @param input - The submitted caseworker details
 * @param administratorMunicipalityId - The municipality selected by an administrator.
 * @returns The created caseworker
 */
export async function createCaseWorker(
  input: CaseWorkerInput,
  administratorMunicipalityId?: number,
): Promise<CaseWorker> {
  const response = await fetch(caseWorkerUrl(administratorMunicipalityId), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

  return readSavedCaseWorker(response, 'saveError');
}

/**
 * Creates the first superuser for a municipality in local development.
 * @param municipalityId - The municipality receiving its first superuser
 * @param input - The submitted caseworker details
 * @returns The created superuser
 */
export async function createFirstSuperUser(
  municipalityId: number,
  input: CaseWorkerInput,
): Promise<CaseWorker> {
  const response = await fetch(
    `/api/municipalities/${municipalityId}/first-superuser`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...input, isSuperUser: true }),
    },
  );

  if (response.status === 404) throw new CaseWorkerSaveError('saveUnavailable');
  return readSavedCaseWorker(response, 'saveError');
}

/**
 * Updates a caseworker and returns the saved details.
 * @param employeeNumber - The selected caseworker’s employee number
 * @param input - The submitted caseworker details
 * @param administratorMunicipalityId - The municipality selected by an administrator.
 * @returns The updated caseworker
 */
export async function updateCaseWorker(
  employeeNumber: string,
  input: CaseWorkerUpdateInput,
  administratorMunicipalityId?: number,
): Promise<CaseWorker> {
  const response = await fetch(
    `${caseWorkerUrl(administratorMunicipalityId)}/${encodeURIComponent(employeeNumber)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    },
  );

  return readSavedCaseWorker(response, 'updateSaveError');
}

/**
 * Deletes a caseworker and releases their assigned applications.
 * @param employeeNumber - The selected caseworker’s employee number
 * @param administratorMunicipalityId - The municipality selected by an administrator.
 * @returns Nothing
 */
export async function deleteCaseWorker(
  employeeNumber: string,
  administratorMunicipalityId?: number,
): Promise<void> {
  const response = await fetch(
    `${caseWorkerUrl(administratorMunicipalityId)}/${encodeURIComponent(employeeNumber)}`,
    {
      method: 'DELETE',
    },
  );

  if (!response.ok) {
    const error = new Error('Could not delete caseworker');
    error.name = `HttpError${response.status}`;
    throw error;
  }
}
