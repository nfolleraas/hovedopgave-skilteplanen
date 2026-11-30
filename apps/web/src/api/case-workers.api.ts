import type {
  CaseWorker,
  CaseWorkerInput,
  CaseWorkerUpdateInput,
} from '../types/case-worker.types.js';

const apiUrl = '/api/case-workers';

const saveErrorsByMessage = {
  'Employee number already exists': 'duplicateEmployeeNumber',
  'A caseworker with this email already exists in this municipality':
    'duplicateEmail',
  'Email already belongs to another caseworker': 'duplicateEmail',
  'The municipality must retain a superuser': 'lastSuperUser',
} as const;

type SaveErrorCode =
  | (typeof saveErrorsByMessage)[keyof typeof saveErrorsByMessage]
  | 'saveForbidden'
  | 'saveNotFound'
  | 'saveUnavailable'
  | 'saveError'
  | 'updateSaveError';

export class CaseWorkerSaveError extends Error {
  readonly code: SaveErrorCode;

  constructor(code: SaveErrorCode) {
    super(code);
    this.code = code;
  }
}

async function readSavedCaseWorker(
  response: Response,
  fallback: 'saveError' | 'updateSaveError',
): Promise<CaseWorker> {
  if (response.ok) return response.json();

  const body: unknown = await response.json().catch(() => null);
  if (typeof body === 'object' && body !== null && 'message' in body) {
    for (const [message, code] of Object.entries(saveErrorsByMessage)) {
      if (body.message === message) throw new CaseWorkerSaveError(code);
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

/** Loads the sagsbehandlere available to the current superuser. */
export async function getCaseWorkers(
  signal: AbortSignal,
): Promise<CaseWorker[]> {
  const response = await fetch(apiUrl, { signal });
  if (!response.ok) throw new Error('Could not load caseworkers');
  return response.json();
}

/** Creates a caseworker and reports the reason if the API rejects the save. */
export async function createCaseWorker(
  input: CaseWorkerInput,
): Promise<CaseWorker> {
  const response = await fetch(apiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

  return readSavedCaseWorker(response, 'saveError');
}

/** Updates a caseworker and returns the saved details. */
export async function updateCaseWorker(
  employeeNumber: string,
  input: CaseWorkerUpdateInput,
): Promise<CaseWorker> {
  const response = await fetch(`${apiUrl}/${employeeNumber}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

  return readSavedCaseWorker(response, 'updateSaveError');
}

/** Deletes a caseworker and releases their assigned applications. */
export async function deleteCaseWorker(employeeNumber: string): Promise<void> {
  const response = await fetch(`${apiUrl}/${employeeNumber}`, {
    method: 'DELETE',
  });

  if (!response.ok) {
    const error = new Error('Could not delete caseworker');
    error.name = `HttpError${response.status}`;
    throw error;
  }
}
