// @vitest-environment node
import Feature from 'ol/Feature.js';
import LineString from 'ol/geom/LineString.js';
import { expect, it, vi } from 'vitest';
import {
  findDrawnRoad,
  getRoadCodes,
} from '../../src/components/ui/map/roadData';

it('selects the official road following the drawing when a highlighted road shares both endpoints', async () => {
  const highlighted = new Feature({
    geometry: new LineString([
      [0, 0],
      [50, 25],
      [100, 0],
    ]),
    vejgeometrikommunekode: '0813',
    vejgeometrivejkode: '0100',
  });
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      Response.json({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: {
              vejgeometrikommunekode: 813,
              vejgeometrivejkode: 101,
            },
            geometry: {
              type: 'LineString',
              coordinates: [
                [0, 0],
                [100, 0],
              ],
            },
          },
        ],
      }),
    ),
  );
  try {
    const match = await findDrawnRoad(
      [0, 0],
      [100, 0],
      10,
      'EPSG:3857',
      new AbortController().signal,
      [highlighted],
    );
    expect(match && getRoadCodes(match.road)).toEqual({
      municipality: '0813',
      road: '0101',
    });
  } finally {
    vi.unstubAllGlobals();
  }
});
