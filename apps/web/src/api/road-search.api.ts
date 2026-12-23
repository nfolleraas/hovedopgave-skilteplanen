import type {
  RoadNameSearchResult,
  RoadSearchResult,
} from '../types/area.types.js';
import { findRoadSuggestions } from './addresses.api.js';

// Keeps the result list short enough to scan.
const searchLimit = 20;

/** Longest search text. Danish road names are far shorter. */
export const roadSearchMaxLength = 100;

/** A road in a postal district, or a road name that narrows the search. */
export type RoadSearchOption = RoadSearchResult | RoadNameSearchResult;

/**
 * Checks whether a search option is a road in a postal district.
 * @param option - The search option to check
 * @returns Whether the option can be selected as a road
 */
export function isRoadSearchResult(
  option: RoadSearchOption,
): option is RoadSearchResult {
  return 'postalCode' in option;
}

/** Searches roads by street name and optionally postal code. */
export interface RoadSearchService {
  /**
   * Searches roads by street name and optionally postal code.
   * @param query - The text the user typed
   * @param signal - Cancels obsolete searches
   * @returns The matching roads, one per postal code, and road names for
   * broad searches
   */
  search(query: string, signal?: AbortSignal): Promise<RoadSearchOption[]>;
}

/** Searches roads through the shared Adressevælger client. */
export const roadSearchService: RoadSearchService = {
  /**
   * Finds roads with their postal districts in Adressevælger.
   * @param query - The text the user typed
   * @param signal - Cancels obsolete searches
   * @returns The matching roads, one per postal code, and road names for
   * broad searches
   * @throws Error if the token is missing, the request fails, or the answer
   * is malformed
   */
  async search(query, signal) {
    const roads = await findRoadSuggestions(
      query.slice(0, roadSearchMaxLength),
      signal,
    );
    return roads.slice(0, searchLimit).map((suggestion) =>
      'postalCode' in suggestion
        ? {
            id: `${suggestion.road}|${suggestion.postalCode}`,
            roadName: suggestion.road,
            postalCode: suggestion.postalCode,
            city: suggestion.city,
          }
        : { id: `name|${suggestion.road}`, roadName: suggestion.road },
    );
  },
};
