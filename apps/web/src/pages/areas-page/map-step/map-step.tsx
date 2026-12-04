import { Alert, Box, Button, Typography } from '@mui/material';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getApiErrorCode } from '../../../api/client.api.js';
import {
  DataforsyningenMap,
  type RoadDialogProps,
} from '../../../components/ui/map/DataforsyningenMap';
import type {
  Area,
  AreaApplication,
  AreaCreateInput,
  RoadSearchResult,
} from '../../../types/area.types.js';
import type { UsageDetails } from '../../application-page/create-road-permit/formTypes';
import { canEditAreas } from '../area-validation.js';
import { areaCardIds } from '../areas-step/area-card-ids.js';
import { RoadAreaDialog, type RoadAreaValues } from './road-area-dialog.js';
import { RoadSearch } from './road-search.js';

interface MapStepProps {
  createArea: (input: AreaCreateInput) => Area;
  application: AreaApplication;
  usageDetails: UsageDetails;
  /** Called after a road is saved as an area, with the usage details. */
  onAreaCreated: (area: Area, usageDetails: UsageDetails) => void;
  onAddManually: () => void;
  addManuallyDisabled: boolean;
}

/**
 * The map section: the road search shows the road on the map, the user draws
 * the stretch, and a dialog saves it as an area together with the usage
 * details (UC-034). A road that cannot be found is added manually.
 * @param props - The application, the usage details and the event handlers
 * @returns The rendered section
 */
export function MapStep({
  createArea,
  application,
  usageDetails,
  onAreaCreated,
  onAddManually,
  addManuallyDisabled,
}: MapStepProps) {
  const { t } = useTranslation();
  const [searchedRoad, setSearchedRoad] = useState<RoadSearchResult | null>(
    null,
  );
  // Areas cannot be added once the application is submitted (UC-035 F2).
  const canEdit = canEditAreas(application.status);

  /**
   * Saves the road as an area and hands the usage details to the form.
   * @param options - Road ownership and usage values selected in the dialog
   * @returns An error message, or null when the area was created
   */
  async function saveRoad({
    roadOwnership,
    ...details
  }: RoadAreaValues): Promise<string | null> {
    if (!roadOwnership) return t('mapStep.ownershipRequired');
    try {
      const area = createArea({
        roadName: details.road,
        roadOwnership,
        postalCode: details.postalCode,
        houseNumberFrom: details.houseNumberFrom || null,
        houseNumberTo: details.houseNumberTo || null,
        alternativeDescription: details.locationDescription || null,
        isManual: false,
      });
      onAreaCreated(area, details);
      return null;
    } catch (error) {
      // The status can change in another tab after the page was loaded.
      return getApiErrorCode(error) === 'APPLICATION_NOT_EDITABLE'
        ? t('areas.notEditable')
        : t('areas.saveError');
    }
  }

  /**
   * Opens the dialog for a road, prefilled with the usage details.
   * @param props - Map dialog controls and the suggested location
   * @returns The road area dialog
   */
  function renderRoadDialog({
    container,
    suggestedLocation,
    onClose,
    onConfirm,
  }: RoadDialogProps) {
    return (
      <RoadAreaDialog
        container={container}
        initialValues={{
          ...usageDetails,
          ...suggestedLocation,
          roadOwnership: '',
        }}
        onClose={onClose}
        onSave={async (values) => {
          const error = await saveRoad(values);
          if (!error) onConfirm();
          return error;
        }}
      />
    );
  }

  return (
    <section aria-labelledby="map-title">
      <Typography component="h3" id="map-title" sx={{ mb: 2 }} variant="h6">
        {t('mapStep.title')}
      </Typography>
      {!canEdit && (
        <Alert severity="info" sx={{ mb: 3 }}>
          {t('areas.notEditable')}
        </Alert>
      )}

      <Box
        sx={{
          display: 'grid',
          gap: 3,
          gridTemplateColumns: { xs: '1fr', md: '3fr 2fr' },
        }}
      >
        <Box sx={{ display: 'grid', gap: 2, minWidth: 0 }}>
          {canEdit && <RoadSearch onSelect={setSearchedRoad} />}
          <DataforsyningenMap
            renderRoadDialog={renderRoadDialog}
            searchedRoad={searchedRoad}
          />
        </Box>

        {canEdit && (
          <Box sx={{ alignContent: 'start', display: 'grid', gap: 1 }}>
            <Typography sx={{ fontWeight: 600 }} variant="body2">
              {t('mapStep.cannotFindRoad')}
            </Typography>
            <Box>
              <Button
                disabled={addManuallyDisabled}
                id={areaCardIds.addManual}
                onClick={onAddManually}
                variant="outlined"
              >
                {t('areas.addManually')}
              </Button>
            </Box>
          </Box>
        )}
      </Box>
    </section>
  );
}
