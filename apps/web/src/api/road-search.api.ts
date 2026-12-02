import type { RoadSearchResult } from '../types/area.types.js';
import { findRoadSuggestions } from './addresses.api.js';

// Keeps the result list short enough to scan.
const searchLimit = 20;

/** Longest search text. Danish road names are far shorter. */
export const roadSearchMaxLength = 100;

/** Searches roads by street name and optionally postal code. */
export interface RoadSearchService {
  /**
   * Searches roads by street name and optionally postal code.
   * @param query - The text the user typed
   * @returns The matching roads, one per postal code
   */
  search(query: string): Promise<RoadSearchResult[]>;
}

/** Searches roads through the shared Adressevælger client. */
export const roadSearchService: RoadSearchService = {
  /**
   * Finds roads with their postal districts in Adressevælger.
   * @param query - The text the user typed
   * @returns The matching roads, one per postal code
   * @throws Error if the token is missing, the request fails, or the answer
   * is malformed
   */
  async search(query) {
    const roads = await findRoadSuggestions(
      query.slice(0, roadSearchMaxLength),
    );
    return roads.slice(0, searchLimit).map(({ road, postalCode, city }) => ({
      id: `${road}|${postalCode}`,
      roadName: road,
      postalCode,
      city,
    }));
  },
};
