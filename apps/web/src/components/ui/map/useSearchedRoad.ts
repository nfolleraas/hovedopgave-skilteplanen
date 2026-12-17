import { boundingExtent } from 'ol/extent.js';
import type Feature from 'ol/Feature.js';
import VectorLayer from 'ol/layer/Vector.js';
import type OpenLayersMap from 'ol/Map.js';
import VectorSource from 'ol/source/Vector.js';
import Stroke from 'ol/style/Stroke.js';
import Style from 'ol/style/Style.js';
import { type RefObject, useEffect, useState } from 'react';
import { type AreaPlace, findRoad } from './findAreaStretch';
import { roadDataAttribution } from './roadData';

/** A road chosen in the road search. A new object locates it again. */
export type SearchedRoad = Pick<AreaPlace, 'roadName' | 'postalCode'>;

type SearchedRoadStatus = 'locating' | 'found' | 'notFound' | 'error';

// Wide and pale, so the drawn stretch in brand blue stays visible on top.
const searchedRoadStyle = new Style({
  stroke: new Stroke({ color: 'rgba(21, 98, 173, 0.35)', width: 12 }),
});
const fitPadding = [48, 48, 48, 48];
const maxFitZoom = 18;

/**
 * Shows the road chosen in the road search on the map: the map zooms to the
 * road and highlights it.
 * @param mapRef - The map to move
 * @param road - The chosen road, or null when no road is chosen
 * @returns The highlight layer and the lookup status
 */
export function useSearchedRoad(
  mapRef: RefObject<OpenLayersMap | null>,
  road: SearchedRoad | null,
) {
  const [status, setStatus] = useState<SearchedRoadStatus | null>(null);
  const [layer] = useState(
    () =>
      new VectorLayer({
        source: new VectorSource<Feature>({
          attributions: roadDataAttribution,
        }),
        style: searchedRoadStyle,
      }),
  );

  useEffect(() => {
    const source = layer.getSource();
    source?.clear();
    const view = mapRef.current?.getView();
    if (!road || !view) {
      setStatus(null);
      return;
    }

    const request = new AbortController();
    setStatus('locating');
    findRoad(road, request.signal)
      .then((found) => {
        if (request.signal.aborted) return;
        if (!found) {
          setStatus('notFound');
          return;
        }
        for (const line of found.lines)
          line.set('searchedRoadName', road.roadName);
        source?.addFeatures(found.lines);
        const extent = found.lines.length
          ? source?.getExtent()
          : boundingExtent([found.point]);
        if (extent) {
          view.fit(extent, { padding: fitPadding, maxZoom: maxFitZoom });
        }
        setStatus('found');
      })
      .catch(() => {
        if (!request.signal.aborted) setStatus('error');
      });

    return () => request.abort();
  }, [mapRef, layer, road]);

  return { layer, status };
}
