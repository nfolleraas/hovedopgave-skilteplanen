import { Alert, Box, Button, Typography } from '@mui/material';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createArea } from '../../../api/areas.api.js';
import { getApiErrorCode } from '../../../api/client.api.js';
import {
  DataforsyningenMap,
  type RoadDialogProps,
} from '../../../components/ui/map/DataforsyningenMap';
import type { Area, AreaApplication } from '../../../types/area.types.js';
import type { RoadLocation } from '../../../utils/validateRoadLocation';
import type { UsageDetails } from '../../application-page/create-road-permit/formTypes';
import { canEditAreas } from '../area-validation.js';
import { RoadAreaDialog, type RoadAreaValues } from './road-area-dialog.js';
import { RoadSearch } from './road-search.js';

interface MapStepProps {
  application: AreaApplication;
  usageDetails: UsageDetails;
  /** Called after a road is saved as an area, with the usage details. */
  onAreaCreated: (area: Area, usageDetails: UsageDetails) => void;
  onAddManually: () => void;
  addManuallyDisabled: boolean;
}

/**
 * The map section: the user finds a road in the search or draws it on the
 * map, and a dialog saves it as an area together with the usage details
 * (UC-034). A road that cannot be found is added manually.
 * @param props - The application, the usage details and the event handlers
 * @returns The rendered section
 */
export function MapStep({
  application,
  usageDetails,
  onAreaCreated,
  onAddManually,
  addManuallyDisabled,
}: MapStepProps) {
  const { t } = useTranslation();
  const [searchedRoad, setSearchedRoad] = useState<RoadLocation | null>(null);
  // Areas cannot be added once the application is submitted (UC-035 F2).
  const canEdit = canEditAreas(application.status);

  /**
   * Saves the road as an area and hands the usage details to the form.
   * @returns An error message, or null when the area was created
   */
  async function saveRoad({
    roadOwnership,
    ...details
  }: RoadAreaValues): Promise<string | null> {
    if (!roadOwnership) return t('mapStep.ownershipRequired');
    try {
      const area = await createArea(application.caseNumber, {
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

  /** Opens the dialog for a road, prefilled with the usage details. */
  function renderRoadDialog({
    container,
    suggestedLocation,
    onClose,
    onConfirm,
  }: Omit<RoadDialogProps, 'container'> &
    Partial<Pick<RoadDialogProps, 'container'>>) {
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
          {canEdit && (
            <RoadSearch
              onSelect={(road) =>
                setSearchedRoad({
                  road: road.roadName,
                  postalCode: road.postalCode,
                  city: road.city,
                  houseNumberFrom: '',
                  houseNumberTo: '',
                })
              }
            />
          )}
          <DataforsyningenMap renderRoadDialog={renderRoadDialog} />
        </Box>

        {canEdit && (
          <Box sx={{ alignContent: 'start', display: 'grid', gap: 1 }}>
            <Typography sx={{ fontWeight: 600 }} variant="body2">
              {t('mapStep.cannotFindRoad')}
            </Typography>
            <Box>
              <Button
                disabled={addManuallyDisabled}
                onClick={onAddManually}
                variant="outlined"
              >
                {t('areas.addManually')}
              </Button>
            </Box>
          </Box>
        )}
      </Box>

      {searchedRoad &&
        renderRoadDialog({
          suggestedLocation: searchedRoad,
          onClose: () => setSearchedRoad(null),
          onConfirm: () => setSearchedRoad(null),
        })}
    </section>
  );
}
