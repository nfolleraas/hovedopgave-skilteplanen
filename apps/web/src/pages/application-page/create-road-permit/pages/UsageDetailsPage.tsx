import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Divider,
  MenuItem,
  TextField,
} from '@mui/material';
import { useTranslation } from 'react-i18next';
import { isDirty } from '../../../areas-page/area-edit-state.js';
import { canEditAreas } from '../../../areas-page/area-validation.js';
import { AreasStep } from '../../../areas-page/areas-step/areas-step.js';
import { labelAboveSlots } from '../../../areas-page/form-field-helpers.js';
import { MapStep } from '../../../areas-page/map-step/map-step.js';
import type { ApplicationAreas } from '../../../areas-page/use-application-areas.js';
import type { UsageDetails } from '../formTypes';
import { getUsageLabel } from '../permitOptions';

type UsageDetailsPageProps = {
  areas: ApplicationAreas;
  usageTypes: string[] | null | undefined;
  onRetryUsageTypes: () => void;
  showErrors: boolean;
  usageDescriptionError?: string;
  value: UsageDetails;
  onChange: (value: UsageDetails) => void;
};

/**
 * Shows the map and local area editor while retaining the current usage details.
 * @param props - The local area state, usage details and change handler
 * @returns The usage step with its area editor
 */
export function UsageDetailsPage({
  areas: { load, state, dispatch, createArea, updateArea },
  usageTypes,
  onRetryUsageTypes,
  showErrors,
  usageDescriptionError,
  value,
  onChange,
}: UsageDetailsPageProps) {
  const { t } = useTranslation();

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
      {usageTypes !== undefined && !usageTypes?.length && (
        <Alert
          action={
            <Button onClick={onRetryUsageTypes} size="small">
              {t('permit.materials.retryTypes')}
            </Button>
          }
          severity="error"
        >
          {t('permit.usage.loadError')}
        </Alert>
      )}
      <TextField
        disabled={!canEditAreas(load.application.status) || !usageTypes?.length}
        error={showErrors && !value.usage}
        fullWidth
        helperText={
          usageTypes === undefined
            ? t('permit.usage.loading')
            : showErrors && !value.usage && t('permit.errors.usage')
        }
        id="permit-usage"
        label={t('permit.usage.label')}
        onChange={(event) =>
          onChange({
            ...value,
            usage: event.target.value,
            usageDescription: undefined,
          })
        }
        required
        select
        slotProps={labelAboveSlots}
        value={value.usage}
      >
        {value.usage && !usageTypes?.includes(value.usage) && (
          <MenuItem disabled sx={{ display: 'none' }} value={value.usage}>
            {getUsageLabel(t, value.usage)}
          </MenuItem>
        )}
        {usageTypes?.map((key) => (
          <MenuItem key={key} value={key}>
            {getUsageLabel(t, key)}
          </MenuItem>
        ))}
      </TextField>
      {(value.usage === 'Other' || value.usage === 'Andet') && (
        <TextField
          disabled={!canEditAreas(load.application.status)}
          error={Boolean(usageDescriptionError)}
          fullWidth
          helperText={usageDescriptionError}
          id="permit-usage-description"
          label={t('permit.usage.description')}
          name="usageDescription"
          onChange={(event) =>
            onChange({ ...value, usageDescription: event.target.value })
          }
          required
          slotProps={labelAboveSlots}
          value={value.usageDescription ?? ''}
        />
      )}

      <Divider />

      <MapStep
        addManuallyDisabled={isDirty(state)}
        application={load.application}
        createArea={createArea}
        onAreaCreated={(area, usageDetails) => {
          dispatch({ type: 'added', areas: [area] });
          onChange(usageDetails);
        }}
        usageDetails={value}
      />
      <AreasStep
        application={load.application}
        createArea={createArea}
        dispatch={dispatch}
        onSaveDates={(startDate, endDate) =>
          onChange({ ...value, startDate, endDate })
        }
        showErrors={showErrors}
        state={{
          ...state,
          draft: state.draft
            ? {
              startDate: value.startDate,
              endDate: value.endDate,
              ...state.draft,
            }
            : null,
        }}
        updateArea={updateArea}
      />
    </Box>
  );
}
