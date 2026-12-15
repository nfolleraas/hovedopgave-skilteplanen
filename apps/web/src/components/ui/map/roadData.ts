import { type Coordinate, squaredDistance } from 'ol/coordinate.js';
import type { Extent } from 'ol/extent.js';
import { boundingExtent, buffer } from 'ol/extent.js';
import type Feature from 'ol/Feature.js';
import GeoJSON from 'ol/format/GeoJSON.js';
import LineString from 'ol/geom/LineString.js';
import { snapRoadLine } from './snapRoadLine';

export const roadReferenceLayerName = 'vrd:vrd_couplings';
export const roadDataAttribution =
  '&copy; <a href="https://www.vejdirektoratet.dk/" target="_blank" rel="noopener noreferrer">Vejdirektoratet</a>';

type RoadCodes = { municipality: string; road: string };

/** Extracts usable municipality and road codes from a road feature. */
export function getRoadCodes(feature: Feature): RoadCodes | undefined {
  const municipality = String(feature.get('vejgeometrikommunekode')).trim();
  const road = String(feature.get('vejgeometrivejkode')).trim();
  if (
    /^\d{1,4}$/.test(municipality) &&
    /^\d{1,4}$/.test(road) &&
    Number(road) > 0
  ) {
    return {
      municipality: municipality.padStart(4, '0'),
      road: road.padStart(4, '0'),
    };
  }
}

const roadFormat = new GeoJSON();

/** Fetches road line geometry within a map extent and optionally filters by municipality and road code. */
export async function readRoads(
  extent: Extent,
  projection: string,
  signal: AbortSignal,
  codes?: RoadCodes,
) {
  const url = new URL('https://geocloud.vd.dk/vrd/wfs');
  const params = new URLSearchParams({
    service: 'WFS',
    version: '2.0.0',
    request: 'GetFeature',
    typeNames: roadReferenceLayerName,
    srsName: projection,
    outputFormat: 'application/json',
    count: '500',
  });
  if (codes) {
    params.set(
      'CQL_FILTER',
      `BBOX(wkb_geometry_2d,${extent.join(',')},'${projection}') AND vejgeometrikommunekode='${codes.municipality}' AND vejgeometrivejkode='${codes.road}'`,
    );
  } else {
    params.set('bbox', [...extent, projection].join(','));
  }
  url.search = params.toString();

  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
  });
  if (!response.ok) throw new Error('Road lookup failed');
  const data = await response.json();
  if (data?.type !== 'FeatureCollection' || !Array.isArray(data.features)) {
    throw new Error('Invalid road geometry response');
  }

  return roadFormat
    .readFeatures(data, {
      dataProjection: projection,
      featureProjection: projection,
    })
    .filter((feature) => {
      const type = feature.getGeometry()?.getType();
      return type === 'LineString' || type === 'MultiLineString';
    });
}

type DrawnRoad = { road: Feature; line: LineString };

/**
 * Matches the drawing to a connected official road using offsets along its length.
 * @param start - First drawing point.
 * @param end - Last drawing point.
 * @param radius - Maximum endpoint offset in map units.
 * @param projection - Map coordinate system.
 * @param signal - Caller cancellation.
 * @param highlighted - Locally available official road features.
 * @returns The matched road feature and snapped stretch, when found.
 */
export async function findDrawnRoad(
  start: Coordinate,
  end: Coordinate,
  radius: number,
  projection: string,
  signal: AbortSignal,
  highlighted: Feature[],
): Promise<DrawnRoad | undefined> {
  const extent = buffer(boundingExtent([start, end]), radius * 2);
  const roads = await readRoads(extent, projection, signal).catch((error) => {
    if (signal.aborted || !highlighted.length) throw error;
    return [];
  });
  const groups = new Map<string | Feature, Feature[]>();
  for (const feature of [...highlighted, ...roads]) {
    const codes = getRoadCodes(feature);
    const key = codes ? codes.municipality + codes.road : feature;
    const group = groups.get(key);
    if (group) group.push(feature);
    else groups.set(key, [feature]);
  }

  const drawing = new LineString([start, end]);
  let best: DrawnRoad | undefined;
  let bestScore = Infinity;
  for (const group of groups.values()) {
    const line = snapRoadLine(group, start, end, radius);
    if (!line) continue;
    let score = 0;
    for (const fraction of [0, 0.25, 0.5, 0.75, 1]) {
      score += squaredDistance(
        drawing.getCoordinateAt(fraction),
        line.getCoordinateAt(fraction),
      );
    }
    if (score < bestScore) {
      bestScore = score;
      best = { road: group[0], line };
    }
  }
  return best;
}
