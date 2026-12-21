import { Alert, Box, Button, Divider, Typography } from '@mui/material';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  DataforsyningenMap,
  type RoadDialogProps,
} from '../../../components/ui/map/DataforsyningenMap';
import type {
  Area,
  AreaApplication,
  AreaCreateInput,
} from '../../../types/area.types.js';
import type { UsageDetails } from '../../application-page/create-road-permit/formTypes';
import { canEditAreas } from '../area-validation.js';
import { areaCardIds } from '../areas-step/area-card-ids.js';
import { AreaDialog } from './area-dialog.js';

export interface MapStepProps {
  createArea: (input: AreaCreateInput) => Area;
  application: AreaApplication;
  usageDetails: UsageDetails;
  /** Called after a road is saved as an area, with the usage details. */
  onAreaCreated: (area: Area, usageDetails: UsageDetails) => void;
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
  addManuallyDisabled,
}: MapStepProps) {
  const { t } = useTranslation();
  // Areas cannot be added once the application is submitted (UC-035 F2).
  const canEdit = canEditAreas(application.status);

  const [manualOpen, setManualOpen] = useState(false);

  /**
   * Opens the shared area editor for a manual or drawn road.
   * @param map - The suggested location and map callbacks for a drawn road
   * @returns The creation dialog
   */
  function renderRoadDialog(map?: RoadDialogProps) {
    return (
      <AreaDialog
        application={application}
        createArea={createArea}
        map={map}
        onAreaCreated={onAreaCreated}
        onClose={() => setManualOpen(false)}
        usageDetails={usageDetails}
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

      <Box sx={{ display: 'grid', gap: 2 }}>
        <DataforsyningenMap
          allowRoadSearch={canEdit}
          renderRoadDialog={renderRoadDialog}
        />
        {canEdit && (
          <>
            <Divider />
            <Box
              sx={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                gap: 1.5,
              }}
            >
              <Typography id="manual-road-help" variant="body2">
                {t('areas.addManuallyHelp')}
              </Typography>
              <Button
                aria-describedby="manual-road-help"
                disabled={addManuallyDisabled}
                id={areaCardIds.addManual}
                onClick={() => setManualOpen(true)}
                sx={{ minHeight: 56 }}
                variant="outlined"
              >
                {t('areas.addManually')}
              </Button>
            </Box>
          </>
        )}
        {canEdit && manualOpen && renderRoadDialog()}
      </Box>
    </section>
  );
}
