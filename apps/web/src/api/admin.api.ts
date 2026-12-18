import type { CaseWorker } from '../types/case-worker.types.js';
import type { Municipality } from '../types/municipality.types.js';
import { apiClient } from './client.api.js';

export type AdminMunicipality = Pick<
  Municipality,
  'id' | 'name' | 'region' | 'email' | 'phoneNumber'
>;

export type AdminCaseWorker = Pick<
  CaseWorker,
  'employeeNumber' | 'name' | 'email' | 'phoneNumber' | 'municipalityId'
>;

export type AdminAdministrator = {
  uuid: string;
  name: string;
  email: string;
};

/**
 * Loads municipalities for the administration dashboard.
 * @param signal - Optional signal to cancel the request.
 * @returns The municipalities with their contact details.
 */
export function getAdminMunicipalities(
  signal?: AbortSignal,
): Promise<AdminMunicipality[]> {
  return apiClient.get<AdminMunicipality[]>('/admin/municipalities', signal);
}

/**
 * Loads caseworkers across municipalities for the administration dashboard.
 * @param signal - Optional signal to cancel the request.
 * @returns The caseworkers with their municipality identifiers.
 */
export function getAdminCaseWorkers(
  signal?: AbortSignal,
): Promise<AdminCaseWorker[]> {
  return apiClient.get<AdminCaseWorker[]>('/admin/case-workers', signal);
}

/**
 * Loads administrators for the administration dashboard.
 * @param signal - Optional signal to cancel the request.
 * @returns The administrators with their names and email addresses.
 */
export function getAdminAdministrators(
  signal?: AbortSignal,
): Promise<AdminAdministrator[]> {
  return apiClient.get<AdminAdministrator[]>('/admin/administrators', signal);
}
