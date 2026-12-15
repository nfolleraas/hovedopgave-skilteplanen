import { type Coordinate, squaredDistance } from 'ol/coordinate.js';
import { buffer } from 'ol/extent.js';
import type Feature from 'ol/Feature.js';
import type LineString from 'ol/geom/LineString.js';
import { transform, transformExtent } from 'ol/proj.js';
import {
  findRoadSuggestions,
  lookupAddressDetails,
  searchAddresses,
} from '../../../api/addresses.api';
import { getDataforsyningenToken } from '../../../config/env.js';
import { reportError } from '../../../lib/report-error';
import { compareHouseNumbers } from '../../../utils/validateHouseNumberRange';
import type { RoadLocation } from '../../../utils/validateRoadLocation';
import { findRoadName } from './findRoadName';
import { getRoadCodes } from './roadData';

const addressSearchRadius = 130;
const addressRoadTolerance = 80;

type AddressCandidate = {
  id: string;
  street: string;
  municipality: string;
  distance: number;
  position: number;
};

/** Narrows an unknown value to a non-null object for response validation.
 * @param value - The value to check
 * @returns Whether the value is a non-array object
 */
function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Compares road names while ignoring case and surrounding whitespace.
 * @param first - The first road name
 * @param second - The second road name
 * @returns Whether the normalized names match
 */
function sameName(first: string, second: string): boolean {
  return (
    first.trim().toLocaleLowerCase('da') ===
    second.trim().toLocaleLowerCase('da')
  );
}

/** Projects a point onto a line and returns its distance and along-line position.
 * @param point - The point to project
 * @param line - The road line to project onto
 * @returns The distance from the line and the projected position along it
 */
function projectOntoLine(
  point: Coordinate,
  line: LineString,
): { distance: number; position: number } {
  const coordinates = line.getCoordinates();
  let distanceAlongLine = 0;
  let closestDistance = Infinity;
  let closestPosition = 0;

  for (let index = 1; index < coordinates.length; index += 1) {
    const start = coordinates[index - 1];
    const end = coordinates[index];
    if (!start || !end) continue;

    const deltaX = end[0] - start[0];
    const deltaY = end[1] - start[1];
    const segmentLengthSquared = deltaX ** 2 + deltaY ** 2;
    const segmentLength = Math.sqrt(segmentLengthSquared);
    if (segmentLength === 0) continue;

    const fraction = Math.max(
      0,
      Math.min(
        1,
        ((point[0] - start[0]) * deltaX + (point[1] - start[1]) * deltaY) /
          segmentLengthSquared,
      ),
    );
    const closestPoint: Coordinate = [
      start[0] + fraction * deltaX,
      start[1] + fraction * deltaY,
    ];
    const distance = squaredDistance(point, closestPoint);

    if (distance < closestDistance) {
      closestDistance = distance;
      closestPosition = distanceAlongLine + fraction * segmentLength;
    }
    distanceAlongLine += segmentLength;
  }

  return { distance: Math.sqrt(closestDistance), position: closestPosition };
}

/** Finds active address points near the full road stretch and orders them along it.
 * @param line - The snapped road stretch
 * @param projection - The projection used by the road geometry
 * @param signal - Cancels the address request
 * @returns Active address candidates ordered along the road
 */
async function addressesAlongRoad(
  line: LineString,
  projection: string,
  signal: AbortSignal,
): Promise<AddressCandidate[]> {
  const token = getDataforsyningenToken();
  if (!token) throw new Error('Nearby address lookup is not configured.');
  const extent = transformExtent(
    buffer(line.getExtent(), addressSearchRadius),
    projection,
    'EPSG:4326',
  );
  const url = new URL(
    'https://api.dataforsyningen.dk/ogcapi/features/ad_inspire/collections/address/items',
  );
  url.search = new URLSearchParams({
    token,
    bbox: extent.join(','),
    limit: '1000',
    f: 'json',
  }).toString();

  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error('Nearby address lookup failed');
  const payload: unknown = await response.json();
  if (!isObject(payload) || !Array.isArray(payload.features)) {
    throw new Error('Invalid nearby address response');
  }

  const candidates = new Map<string, AddressCandidate>();
  for (const feature of payload.features) {
    if (!isObject(feature)) continue;
    const properties = isObject(feature.properties)
      ? feature.properties
      : undefined;
    const geometry = isObject(feature.geometry) ? feature.geometry : undefined;
    const coordinates = geometry?.coordinates;
    if (
      typeof properties?.inspireid !== 'string' ||
      typeof properties.component_thoroughfarename !== 'string' ||
      properties.status !== 'current' ||
      !Array.isArray(coordinates) ||
      coordinates.length < 2 ||
      !Number.isFinite(coordinates[0]) ||
      !Number.isFinite(coordinates[1])
    ) {
      continue;
    }

    const location = transform(
      [coordinates[0], coordinates[1]],
      'EPSG:4326',
      projection,
    );
    const projected = projectOntoLine(location, line);
    if (projected.distance > addressRoadTolerance) continue;

    const candidate: AddressCandidate = {
      id: properties.inspireid,
      street: properties.component_thoroughfarename,
      municipality:
        typeof properties.component_adminunitname_3 === 'string'
          ? properties.component_adminunitname_3.trim()
          : '',
      distance: projected.distance,
      position: projected.position,
    };
    const existing = candidates.get(candidate.id);
    if (!existing || candidate.distance < existing.distance) {
      candidates.set(candidate.id, candidate);
    }
  }

  return [...candidates.values()].sort(
    (first, second) => first.position - second.position,
  );
}

/** Limits address detail lookups to candidates at each end of each nearby street.
 * @param candidates - Address points found around the full stretch
 * @param roadName - The selected road name, when available
 * @returns Unique candidates suitable for detail lookup
 */
function selectEndpointCandidates(
  candidates: AddressCandidate[],
  roadName: string,
): AddressCandidate[] {
  const matchingName = roadName
    ? candidates.filter((candidate) => sameName(candidate.street, roadName))
    : candidates;
  const groups = new Map<string, AddressCandidate[]>();
  for (const candidate of matchingName) {
    const key = `${candidate.street}|${candidate.municipality}`;
    const group = groups.get(key);
    if (group) group.push(candidate);
    else groups.set(key, [candidate]);
  }

  const selected = new Map<string, AddressCandidate>();
  for (const group of groups.values()) {
    for (const candidate of [...group.slice(0, 3), ...group.slice(-3)]) {
      selected.set(candidate.id, candidate);
    }
  }
  return [...selected.values()].sort(
    (first, second) => first.position - second.position,
  );
}

/** Builds an address suggestion for a snapped stretch and leaves conflicting postal districts blank.
 * @param feature - The matched road feature and its road identifiers
 * @param line - The snapped part of the road selected by the user
 * @param projection - The projection used by the road geometry
 * @param signal - Cancels external address requests
 * @returns The road and any unambiguous address details found along the stretch
 */
export async function findRoadRange(
  feature: Feature,
  line: LineString,
  projection: string,
  signal: AbortSignal,
): Promise<RoadLocation> {
  const codes = getRoadCodes(feature);
  const lookupSignal = AbortSignal.any([signal, AbortSignal.timeout(10_000)]);
  const [candidateResult, nameResult] = await Promise.allSettled([
    addressesAlongRoad(line, projection, lookupSignal),
    feature.get('searchedRoadName') ?? findRoadName(feature, lookupSignal),
  ]);

  let candidates: AddressCandidate[] = [];
  if (candidateResult.status === 'fulfilled') {
    candidates = candidateResult.value;
  } else if (!signal.aborted) {
    reportError('Nearby address lookup failed', candidateResult.reason);
  }

  let roadName = '';
  if (nameResult.status === 'fulfilled') {
    roadName = nameResult.value;
  } else if (!signal.aborted) {
    reportError('Road name lookup failed', nameResult.reason);
  }

  if (!roadName && !codes) {
    const nearbyRoads = new Set(
      candidates.map(
        (candidate) =>
          `${candidate.street.toLocaleLowerCase('da')}|${candidate.municipality}`,
      ),
    );
    if (nearbyRoads.size === 1) roadName = candidates[0]?.street ?? '';
  }

  candidates = selectEndpointCandidates(candidates, roadName);
  const fallbackMunicipalities = new Set(
    candidates
      .filter(
        (candidate) =>
          candidate.municipality && sameName(candidate.street, roadName),
      )
      .map((candidate) => candidate.municipality),
  );
  const detailsResults = await Promise.allSettled(
    candidates.map((candidate) =>
      lookupAddressDetails(candidate.id, lookupSignal),
    ),
  );
  const failedLookup = detailsResults.find(
    (result) => result.status === 'rejected',
  );
  if (failedLookup?.status === 'rejected' && !signal.aborted) {
    reportError('Address detail lookup failed', failedLookup.reason);
  }

  const matches = detailsResults.flatMap((result, index) => {
    const candidate = candidates[index];
    if (!candidate || result.status !== 'fulfilled') return [];

    const address = result.value;
    const addressCodes = address.roadCodes;
    const bothCodesAvailable =
      codes !== undefined && addressCodes !== undefined;
    const codesMatch =
      bothCodesAvailable &&
      Number(addressCodes?.municipality) === Number(codes.municipality) &&
      Number(addressCodes?.road) === Number(codes.road);
    const hasConflictingCodes = bothCodesAvailable && !codesMatch;
    const nameAndMunicipalityMatch =
      (!codes || !addressCodes) &&
      Boolean(roadName) &&
      Boolean(candidate.municipality) &&
      sameName(candidate.street, roadName) &&
      fallbackMunicipalities.size === 1;

    if (hasConflictingCodes || (!codesMatch && !nameAndMunicipalityMatch)) {
      return [];
    }

    return [{ address }];
  });

  // A nearby feature ID may not resolve as an Adressevælger house number.
  if (!matches.length && codes && roadName && !lookupSignal.aborted) {
    try {
      const suggestions = await searchAddresses(roadName, lookupSignal);
      const ids = new Set<string>();
      for (const suggestion of suggestions) {
        if (!suggestion.searchText) ids.add(suggestion.id);
      }
      const requests = [];
      for (const id of ids) {
        requests.push(lookupAddressDetails(id, lookupSignal));
      }
      const results = await Promise.allSettled(requests);
      const located = [];
      for (const result of results) {
        if (result.status === 'rejected') {
          if (!signal.aborted)
            reportError('Road address failed', result.reason);
          continue;
        }
        const address = result.value;
        if (
          !address.coordinates ||
          !sameName(address.street, roadName) ||
          Number(address.roadCodes?.municipality) !==
            Number(codes.municipality) ||
          Number(address.roadCodes?.road) !== Number(codes.road)
        ) {
          continue;
        }
        const point = transform(address.coordinates, 'EPSG:32632', projection);
        const offset = projectOntoLine(point, line);
        if (offset.distance <= addressRoadTolerance) {
          located.push({ address, position: offset.position });
        }
      }
      located.sort((a, b) => a.position - b.position);
      for (const item of located) matches.push({ address: item.address });
    } catch (error) {
      if (!signal.aborted) reportError('Road address search failed', error);
    }
  }
  const first = matches[0];
  const last = matches[matches.length - 1];
  const numbers =
    first && last && first !== last
      ? [first.address.houseNumber, last.address.houseNumber].sort(
          compareHouseNumbers,
        )
      : [];
  const districts = new Map(
    matches.map(({ address }) => [address.postalCode, address.city]),
  );
  // A road can have a postal district even without nearby house numbers.
  if (!matches.length && roadName && !signal.aborted) {
    try {
      const roads = await findRoadSuggestions(roadName, lookupSignal);
      for (const road of roads) {
        if ('postalCode' in road && sameName(road.road, roadName)) {
          districts.set(road.postalCode, road.city);
        }
      }
    } catch (error) {
      if (!signal.aborted) reportError('Postal district lookup failed', error);
    }
  }
  const district = districts.size === 1 ? [...districts][0] : undefined;

  return {
    road: first?.address.street ?? roadName,
    houseNumberFrom: numbers[0] ?? first?.address.houseNumber ?? '',
    houseNumberTo: numbers[1] ?? '',
    postalCode: district?.[0] ?? '',
    city: district?.[1] ?? '',
  };
}
