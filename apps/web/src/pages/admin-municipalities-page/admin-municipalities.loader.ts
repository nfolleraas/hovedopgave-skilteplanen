import type { LoaderFunctionArgs } from 'react-router';
import { apiClient, getApiErrorStatus } from '../../api/client.api.js';
import type { Municipality } from '../../api/municipalities.api.js';

/**
 * Loads the municipality choices for the admin route.
 * @param options - The router request and its cancellation signal
 * @returns Eligible municipalities, or the reason the list could not be loaded
 */
export async function loadAdminMunicipalities({
  request,
}: LoaderFunctionArgs): Promise<Municipality[] | 'unavailable' | 'error'> {
  try {
    return await apiClient.get<Municipality[]>(
      '/municipalities/first-superuser/municipalities',
      request.signal,
    );
  } catch (error) {
    return getApiErrorStatus(error) === 404 ? 'unavailable' : 'error';
  }
}
