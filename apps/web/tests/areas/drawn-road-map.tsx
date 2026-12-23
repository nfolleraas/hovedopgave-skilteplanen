import { useState } from 'react';
import type { RoadDialogProps } from '../../src/components/ui/map/DataforsyningenMap';
import { MapAddressSearch } from '../../src/components/ui/map/MapAddressSearch';
import type { RoadSearchResult } from '../../src/types/area.types';

interface DrawnRoadMapProps {
  renderRoadDialog: (dialog: RoadDialogProps) => React.ReactNode;
  allowRoadSearch: boolean;
}

/**
 * Stands in for the map in tests. A road chosen in the road search is treated
 * as if the user then drew it on the map, so the road dialog opens.
 * @param props - The dialog renderer and road search availability
 * @returns The search control or road dialog
 */
export function DrawnRoadMap({
  renderRoadDialog,
  allowRoadSearch,
}: DrawnRoadMapProps) {
  const [searchedRoad, setSearchedRoad] = useState<RoadSearchResult | null>(
    null,
  );
  if (!searchedRoad)
    return (
      <MapAddressSearch
        onLocate={() => setSearchedRoad(null)}
        onRoad={allowRoadSearch ? setSearchedRoad : undefined}
      />
    );

  /**
   * Closes the simulated road dialog.
   * @returns Nothing
   */
  const close = () => setSearchedRoad(null);
  return renderRoadDialog({
    container: () => document.getElementById('test-map'),
    suggestedLocation: {
      road: searchedRoad.roadName,
      postalCode: searchedRoad.postalCode,
      city: searchedRoad.city,
      houseNumberFrom: '5',
      houseNumberTo: '31',
    },
    onClose: close,
    onConfirm: close,
  });
}
