import type { CaseWorker } from '../types/case-worker.types.js';
import type { Municipality } from '../types/municipality.types.js';
import { apiClient } from './client.api.js';

export type AdminMunicipality = Pick<
  Municipality,
  'id' | 'name' | 'region' | 'email' | 'phoneNumber'
>;

export type AdminCaseWorker = Pick<
  CaseWorker,
  | 'employeeNumber'
  | 'name'
  | 'email'
  | 'phoneNumber'
  | 'municipalityId'
  | 'isSuperUser'
>;

export type AdminAdministrator = {
  uuid: string;
  name: string;
  email: string;
};

/**
 * Rejects malformed dashboard responses before rendering any rows.
 * @param path - The list endpoint.
 * @param isRow - The validator for a single record.
 * @param signal - Optional signal to cancel the request.
 * @returns The validated dashboard rows.
 */
async function loadList<Row>(
  path: string,
  isRow: (value: unknown) => value is Row,
  signal?: AbortSignal,
): Promise<Row[]> {
  const data = await apiClient.get<unknown>(path, signal);
  if (!Array.isArray(data) || !data.every(isRow)) {
    throw new Error(`Invalid dashboard response from ${path}.`);
  }
  return data;
}

/**
 * Checks the display fields of a municipality record.
 * @param row - The untrusted API record.
 * @returns Whether the record matches the dashboard contract.
 */
function isMunicipality(row: unknown): row is AdminMunicipality {
  return (
    typeof row === 'object' &&
    row !== null &&
    'id' in row &&
    Number.isSafeInteger(row.id) &&
    'name' in row &&
    typeof row.name === 'string' &&
    'region' in row &&
    typeof row.region === 'string' &&
    'email' in row &&
    typeof row.email === 'string' &&
    'phoneNumber' in row &&
    typeof row.phoneNumber === 'string'
  );
}

/**
 * Checks the display fields of a caseworker record.
 * @param row - The untrusted API record.
 * @returns Whether the record matches the dashboard contract.
 */
function isCaseWorker(row: unknown): row is AdminCaseWorker {
  return (
    typeof row === 'object' &&
    row !== null &&
    'employeeNumber' in row &&
    typeof row.employeeNumber === 'string' &&
    'name' in row &&
    typeof row.name === 'string' &&
    'email' in row &&
    typeof row.email === 'string' &&
    'phoneNumber' in row &&
    typeof row.phoneNumber === 'string' &&
    'municipalityId' in row &&
    Number.isSafeInteger(row.municipalityId) &&
    'isSuperUser' in row &&
    typeof row.isSuperUser === 'boolean'
  );
}

/**
 * Checks the display fields of a administrator record.
 * @param row - The untrusted API record.
 * @returns Whether the record matches the dashboard contract.
 */
function isAdministrator(row: unknown): row is AdminAdministrator {
  return (
    typeof row === 'object' &&
    row !== null &&
    'uuid' in row &&
    typeof row.uuid === 'string' &&
    'name' in row &&
    typeof row.name === 'string' &&
    'email' in row &&
    typeof row.email === 'string'
  );
}

/**
 * Loads municipalities for the administration dashboard.
 * @param signal - Optional signal to cancel the request.
 * @returns The municipalities with their contact details.
 */
export function getAdminMunicipalities(
  signal?: AbortSignal,
): Promise<AdminMunicipality[]> {
  return loadList('/administrators/municipalities', isMunicipality, signal);
}

/**
 * Loads caseworkers across municipalities for the administration dashboard.
 * @param signal - Optional signal to cancel the request.
 * @returns The caseworkers with their municipality identifiers.
 */
export function getAdminCaseWorkers(
  signal?: AbortSignal,
): Promise<AdminCaseWorker[]> {
  return loadList('/administrators/case-workers', isCaseWorker, signal);
}

/**
 * Loads administrators for the administration dashboard.
 * @param signal - Optional signal to cancel the request.
 * @returns The administrators with their names and email addresses.
 */
export function getAdminAdministrators(
  signal?: AbortSignal,
): Promise<AdminAdministrator[]> {
  return loadList('/administrators', isAdministrator, signal);
}
