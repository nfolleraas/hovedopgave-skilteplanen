import { Box, Typography } from '@mui/material';
import Feature from 'ol/Feature.js';
import Point from 'ol/geom/Point.js';
import TileLayer from 'ol/layer/Tile.js';
import VectorLayer from 'ol/layer/Vector.js';
import OpenLayersMap from 'ol/Map.js';
import TileWMS from 'ol/source/TileWMS.js';
import VectorSource from 'ol/source/Vector.js';
import CircleStyle from 'ol/style/Circle.js';
import Fill from 'ol/style/Fill.js';
import Stroke from 'ol/style/Stroke.js';
import Style from 'ol/style/Style.js';
import View from 'ol/View.js';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type AreaPlace, findAreaStretch } from './findAreaStretch';
import {
  baseLayerName,
  labelLayers,
  mapProjection,
  token,
  wmsUrl,
  wmsVersion,
} from './mapLayers';
import 'ol/ol.css';

/** `unavailable`: the road was not found. `failed`: a lookup failed. */
type Status = 'loading' | 'ready' | 'unavailable' | 'failed';

const statusTextKeys = {
  loading: 'areas.mapExcerpt.loading',
  unavailable: 'areas.mapExcerpt.unavailable',
  failed: 'areas.mapExcerpt.failed',
} as const;

const stretchStyle = [
  new Style({ stroke: new Stroke({ color: '#FFFFFF', width: 8 }) }),
  new Style({
    stroke: new Stroke({ color: '#1562AD', width: 5 }),
    image: new CircleStyle({
      radius: 6,
      fill: new Fill({ color: '#1562AD' }),
      stroke: new Stroke({ color: '#FFFFFF', width: 2 }),
    }),
  }),
];

/**
 * A small, still map of a saved area with the road stretch between the house
 * numbers highlighted. The same location is written out in the area card, so
 * the map itself is hidden from screen readers.
 * @param props - The saved location of the area
 * @returns The rendered map excerpt
 */
export function AreaMapExcerpt({
  roadName,
  postalCode,
  houseNumberFrom,
  houseNumberTo,
}: AreaPlace) {
  const { t } = useTranslation();
  const targetRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<Status>('loading');

  useEffect(() => {
    const target = targetRef.current;
    if (!target || !token) {
      setStatus('unavailable');
      return;
    }
    const controller = new AbortController();
    let map: OpenLayersMap | undefined;
    setStatus('loading');

    findAreaStretch(
      { roadName, postalCode, houseNumberFrom, houseNumberTo },
      controller.signal,
    )
      .then((stretch) => {
        if (controller.signal.aborted) return;
        if (!stretch) {
          setStatus('unavailable');
          return;
        }
        const { line } = stretch;
        // The address points lie beside the road, so a traced stretch is
        // marked at its own ends.
        const points = line
          ? [line.getFirstCoordinate(), line.getLastCoordinate()]
          : stretch.points;
        const source = new VectorSource({
          features: [
            ...(line ? [new Feature(line)] : []),
            ...points.map((point) => new Feature(new Point(point))),
          ],
        });
        map = new OpenLayersMap({
          target,
          layers: [
            new TileLayer({
              source: new TileWMS({
                url: wmsUrl,
                params: {
                  token,
                  LAYERS: [baseLayerName, labelLayers.streetNames].join(','),
                  FORMAT: 'image/png',
                  VERSION: wmsVersion,
                  TRANSPARENT: true,
                },
              }),
            }),
            new VectorLayer({ source, style: stretchStyle }),
          ],
          controls: [],
          interactions: [],
          view: new View({ projection: mapProjection }),
        });
        const extent = source.getExtent();
        if (extent) {
          map.getView().fit(extent, {
            padding: [32, 32, 32, 32],
            maxZoom: 17,
          });
        }
        setStatus('ready');
      })
      .catch(() => {
        // An aborted lookup belongs to an excerpt that is no longer shown.
        if (!controller.signal.aborted) setStatus('failed');
      });

    return () => {
      controller.abort();
      map?.dispose();
    };
  }, [roadName, postalCode, houseNumberFrom, houseNumberTo]);

  return (
    <Box component="figure" sx={{ m: 0 }}>
      <Box
        sx={{
          bgcolor: '#F5F5F5',
          border: '1px solid #BDBDBD',
          borderRadius: 1,
          height: 160,
          overflow: 'hidden',
          position: 'relative',
        }}
      >
        <Box
          aria-hidden="true"
          ref={targetRef}
          sx={{ inset: 0, position: 'absolute' }}
        />
        {status !== 'ready' && (
          <Typography
            color="text.secondary"
            sx={{
              alignItems: 'center',
              display: 'flex',
              inset: 0,
              justifyContent: 'center',
              p: 2,
              position: 'absolute',
              textAlign: 'center',
            }}
            variant="body2"
          >
            {t(statusTextKeys[status])}
          </Typography>
        )}
      </Box>
      {status === 'ready' && (
        <Typography
          color="text.secondary"
          component="figcaption"
          sx={{ display: 'block', mt: 0.5 }}
          variant="caption"
        >
          {t('areas.mapExcerpt.caption')}
        </Typography>
      )}
    </Box>
  );
}
