import type { RoadSearchResult } from '../../types/area.types.js';

/**
 * A named road from Dataforsyningen's GSearch `navngivenvej` resource. Only
 * the fields the app uses are listed. A road that crosses postal codes has
 * them comma-separated, such as `postnummer: '5230,5260'`.
 */
export interface NamedRoad {
  id: string;
  vejnavn: string;
  postnummer: string;
  postnummernavn: string;
}

const namedRoadFields = ['id', 'vejnavn', 'postnummer', 'postnummernavn'];

/**
 * Checks that a GSearch answer is a list of named roads with the fields the
 * app uses. The answer comes from an external service, so its shape is not
 * trusted.
 * @param data - The parsed JSON body
 * @returns The named roads
 * @throws Error if the body is not a list of roads with text fields
 */
export function parseNamedRoads(data: unknown): NamedRoad[] {
  if (!Array.isArray(data)) {
    throw new Error('Dataforsyningen road search did not return a list.');
  }

  return data.map((road: unknown, index) => {
    const record = (road ?? {}) as Record<string, unknown>;
    const missing = namedRoadFields.filter(
      (field) => typeof record[field] !== 'string',
    );
    if (typeof road !== 'object' || missing.length > 0) {
      throw new Error(
        `Dataforsyningen road ${index} is missing ${missing.join(', ')}.`,
      );
    }
    return record as unknown as NamedRoad;
  });
}

/**
 * Maps a named road to road search results. An area has exactly one postal
 * code, so a road that crosses postal codes becomes one result per postal
 * code.
 * @param road - The road from Dataforsyningen
 * @returns One search result per postal code
 * @throws Error if the postal codes are not 4 digits or do not match the
 * cities one to one
 */
export function toRoadSearchResults(road: NamedRoad): RoadSearchResult[] {
  const postalCodes = road.postnummer.split(',').map((code) => code.trim());
  const cities = road.postnummernavn.split(',').map((city) => city.trim());

  if (
    postalCodes.length !== cities.length ||
    postalCodes.some((code) => !/^\d{4}$/.test(code)) ||
    cities.some((city) => !city)
  ) {
    throw new Error(
      `Dataforsyningen road ${road.id} has invalid postal codes ` +
        `"${road.postnummer}" or cities "${road.postnummernavn}".`,
    );
  }

  return postalCodes.map((postalCode, index) => ({
    id: postalCodes.length > 1 ? `${road.id}-${postalCode}` : road.id,
    roadName: road.vejnavn,
    postalCode,
    city: cities[index],
  }));
}
