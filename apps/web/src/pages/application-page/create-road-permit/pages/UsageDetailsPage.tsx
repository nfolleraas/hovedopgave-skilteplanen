import { Alert, Box, CircularProgress } from '@mui/material';
import { useTranslation } from 'react-i18next';
import { usePendingFocus } from '../../../../hooks/use-pending-focus.js';
import { isDirty, nextManualKey } from '../../../areas-page/area-edit-state.js';
import { areaCardIds } from '../../../areas-page/areas-step/area-card-ids.js';
import { AreasStep } from '../../../areas-page/areas-step/areas-step.js';
import { MapStep } from '../../../areas-page/map-step/map-step.js';
import type { ApplicationAreas } from '../../../areas-page/use-application-areas.js';
import type { UsageDetails } from '../formTypes';

type UsageDetailsPageProps = {
  areas: ApplicationAreas;
  showErrors: boolean;
  value: UsageDetails;
  onChange: (value: UsageDetails) => void;
};

/** Shows the map on top and the areas below it. Saving a road on the map also fills in the usage details. */
export function UsageDetailsPage({
  areas: { load, state, dispatch },
  showErrors,
  value,
  onChange,
}: UsageDetailsPageProps) {
  const { t } = useTranslation();
  const setFocusId = usePendingFocus(false, { smoothScroll: true });

  if (load.status === 'loading') {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
        <CircularProgress aria-label={t('areas.loading')} />
      </Box>
    );
  }
  if (load.status === 'error') {
    return <Alert severity="error">{t('areas.loadError')}</Alert>;
  }

  return (
    <Box sx={{ display: 'grid', gap: 5 }}>
      <MapStep
        addManuallyDisabled={isDirty(state)}
        application={load.application}
        onAddManually={() => {
          // Focusing the new area's heading glides the empty form into view.
          setFocusId(areaCardIds.title(nextManualKey(state)));
          dispatch({ type: 'addManual' });
        }}
        onAreaCreated={(area, usageDetails) => {
          dispatch({ type: 'added', areas: [area] });
          onChange(usageDetails);
        }}
        usageDetails={value}
      />
      <AreasStep
        application={load.application}
        dispatch={dispatch}
        showErrors={showErrors}
        state={state}
      />
    </Box>
  );
}
