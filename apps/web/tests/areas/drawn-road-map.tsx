import { useState } from 'react';
import type { RoadDialogProps } from '../../src/components/ui/map/DataforsyningenMap';
import type { RoadSearchResult } from '../../src/types/area.types';

interface DrawnRoadMapProps {
  renderRoadDialog: (dialog: RoadDialogProps) => React.ReactNode;
  /** MapStep passes the whole search result to the map. */
  searchedRoad?: RoadSearchResult | null;
}

/**
 * Stands in for the map in tests. A road chosen in the road search is treated
 * as if the user then drew it on the map, so the road dialog opens.
 * @param props - The dialog renderer and the searched road
 * @returns The road dialog, or nothing while no road is drawn
 */
export function DrawnRoadMap({
  renderRoadDialog,
  searchedRoad,
}: DrawnRoadMapProps) {
  const [closedRoad, setClosedRoad] = useState<RoadSearchResult | null>(null);
  if (!searchedRoad || searchedRoad === closedRoad) return null;

  /** Closes the dialog for this road, like the map does after drawing. */
  const close = () => setClosedRoad(searchedRoad);
  return renderRoadDialog({
    container: () => null,
    suggestedLocation: {
      road: searchedRoad.roadName,
      postalCode: searchedRoad.postalCode,
      city: searchedRoad.city,
      houseNumberFrom: '',
      houseNumberTo: '',
    },
    onClose: close,
    onConfirm: close,
  });
}
