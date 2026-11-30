import type { Coordinate } from 'ol/coordinate.js';
import { boundingExtent, buffer } from 'ol/extent.js';
import type LineString from 'ol/geom/LineString.js';
import { transform } from 'ol/proj.js';
import { getAddressData, searchAddresses } from '../../../utils/adressevaelger';
import { mapProjection } from './mapLayers';
import { readRoads } from './roadData';
import { snapRoadLine } from './snapRoadLine';

/** The saved location of an area. */
export interface AreaPlace {
  roadName: string;
  postalCode: string;
  houseNumberFrom: string | null;
  houseNumberTo: string | null;
}

/** The located area in the map projection. */
export interface AreaStretch {
  /** The address points of the house numbers, or one point on the road. */
  points: Coordinate[];
  /** The road between the two house numbers, when it could be traced. */
  line?: LineString;
}

type AddressDetails = {
  husnummer?: {
    postnummer?: { postnr?: string };
    adgangspunkt?: { koordinater?: { x?: number; y?: number } };
    navngivenvejkommunedel?: { kommune?: string; vejkode?: string };
  };
};

type Address = {
  coordinate: Coordinate;
  codes?: { municipality: string; road: string };
};

// Adressevælger answers in ETRS89 / UTM 32N. OpenLayers knows the WGS 84
// version of the zone, which differs by less than a metre in Denmark.
const addressProjection = 'EPSG:32632';
// About 45 metres in Denmark: an address point lies beside the road.
const roadTolerance = 80;

/**
 * Compares names and house numbers without case or surrounding spaces.
 * @param first - The value from Adressevælger, which may be missing
 * @param second - The saved value
 * @returns True if the values are the same
 */
function same(first: string | undefined, second: string) {
  return (
    (first ?? '').trim().toLocaleLowerCase('da') ===
    second.trim().toLocaleLowerCase('da')
  );
}

/**
 * Finds the address point of a house number, or of any address on the road
 * when no house number is given.
 * @param place - The road and postal code
 * @param houseNumber - The house number, or an empty string
 * @param signal - Aborts the lookups
 * @returns The address point and road codes, or undefined if not found
 * @throws Error if Adressevælger cannot be reached
 */
async function findAddress(
  { roadName, postalCode }: AreaPlace,
  houseNumber: string,
  signal: AbortSignal,
): Promise<Address | undefined> {
  const text = houseNumber
    ? `${roadName} ${houseNumber}, ${postalCode}`
    : `${roadName}, ${postalCode}`;
  const results = await searchAddresses(text, signal, { limit: 5 });

  for (const result of results) {
    if (
      result.type !== 'husnummer' ||
      !result.id ||
      !same(result.vejnavn, roadName) ||
      (houseNumber && !same(result.husnummer, houseNumber))
    ) {
      continue;
    }
    const { husnummer } = await getAddressData<AddressDetails>(
      encodeURIComponent(result.id),
      new URLSearchParams(),
      signal,
    );
    const point = husnummer?.adgangspunkt?.koordinater;
    if (
      husnummer?.postnummer?.postnr !== postalCode ||
      typeof point?.x !== 'number' ||
      typeof point.y !== 'number'
    ) {
      continue;
    }
    const road = husnummer.navngivenvejkommunedel;
    return {
      coordinate: transform(
        [point.x, point.y],
        addressProjection,
        mapProjection,
      ),
      codes:
        road?.kommune && road.vejkode
          ? { municipality: road.kommune, road: road.vejkode }
          : undefined,
    };
  }
}

/**
 * Locates a saved area for the map excerpt. The house numbers are found in
 * Adressevælger, and the road between them is traced on Vejdirektoratet's
 * road network.
 * @param place - The road, postal code and house numbers of the area
 * @param signal - Aborts the lookups
 * @returns The located area, or undefined when the road was not found
 * @throws Error if Adressevælger or the road network cannot be read, so a
 * failed lookup is not shown as a road that does not exist
 */
export async function findAreaStretch(
  place: AreaPlace,
  signal: AbortSignal,
): Promise<AreaStretch | undefined> {
  const numbers = [
    ...new Set(
      [place.houseNumberFrom, place.houseNumberTo]
        .map((number) => number?.trim() ?? '')
        .filter(Boolean),
    ),
  ];
  const found = await Promise.all(
    (numbers.length ? numbers : ['']).map((number) =>
      findAddress(place, number, signal),
    ),
  );
  const addresses = found.filter((address) => address !== undefined);
  if (!addresses.length) return;

  const points = addresses.map(({ coordinate }) => coordinate);
  const [start, end] = addresses;
  if (!end || !start.codes) return { points };

  const roads = await readRoads(
    buffer(boundingExtent(points), roadTolerance * 2),
    mapProjection,
    signal,
    start.codes,
  );
  const line = snapRoadLine(
    roads,
    start.coordinate,
    end.coordinate,
    roadTolerance,
  );
  return { points, line };
}
