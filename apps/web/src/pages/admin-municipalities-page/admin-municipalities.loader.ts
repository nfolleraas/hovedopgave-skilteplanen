import type { LoaderFunctionArgs } from 'react-router';
import {
  getMunicipalities,
  type Municipality,
} from '../../api/municipalities.api.js';

/**
 * Loads the municipality choices for the admin route.
 * @param options - The router request and its cancellation signal
 * @returns Municipality choices, or null when the listing is unavailable
 */
export async function loadAdminMunicipalities({
  request,
}: LoaderFunctionArgs): Promise<Municipality[] | null> {
  try {
    return await getMunicipalities(request.signal);
  } catch {
    return null;
  }
}
