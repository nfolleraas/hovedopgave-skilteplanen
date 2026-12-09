import type { LoaderFunctionArgs } from 'react-router';
import { apiClient, getApiErrorStatus } from '../../api/client.api.js';
import {
  getMunicipalities,
  type Municipality,
} from '../../api/municipalities.api.js';

export type MunicipalitySetupChoices = {
  municipalities: Municipality[];
  eligibleIds: number[] | 'unavailable' | 'error';
} | null;

/**
 * Starts loading the municipality overview without blocking the creation form.
 * @param options - The router request and its cancellation signal
 * @returns A promise for the choices shown in the overview
 */
export function loadAdminMunicipalities({ request }: LoaderFunctionArgs): {
  choices: Promise<MunicipalitySetupChoices>;
} {
  return { choices: loadSetupChoices(request.signal) };
}

/**
 * Loads all municipalities and their local first-superuser eligibility.
 * @param signal - The router signal that cancels both requests
 * @returns The overview data, or null if the municipality list fails
 */
async function loadSetupChoices(
  signal: AbortSignal,
): Promise<MunicipalitySetupChoices> {
  try {
    const [municipalities, eligibleIds] = await Promise.all([
      getMunicipalities(signal),
      loadEligibleIds(signal),
    ]);
    return { municipalities, eligibleIds };
  } catch {
    return null;
  }
}

/**
 * Fetches eligible municipality IDs and preserves an unavailable status.
 * @param signal - The router signal that cancels the request
 * @returns The eligible IDs or the reason eligibility could not be checked
 */
async function loadEligibleIds(
  signal: AbortSignal,
): Promise<number[] | 'unavailable' | 'error'> {
  try {
    const eligible = await apiClient.get<Municipality[]>(
      '/municipalities/first-superuser/municipalities',
      signal,
    );
    return eligible.map(
      /**
       * Reads the identifier of an eligible municipality.
       * @param municipality - An eligible municipality
       * @returns Its identifier
       */
      (municipality) => municipality.id,
    );
  } catch (error) {
    return getApiErrorStatus(error) === 404 ? 'unavailable' : 'error';
  }
}
