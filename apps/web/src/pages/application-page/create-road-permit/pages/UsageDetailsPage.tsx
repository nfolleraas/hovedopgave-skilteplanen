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
  usageError?: string;
  value: UsageDetails;
  onChange: (value: UsageDetails) => void;
};

type UsageSelectProps = Omit<
  UsageDetailsPageProps,
  'areas' | 'usageDescriptionError'
> & { disabled: boolean };

/**
 * Shows usage choices, validation feedback and a retry action for unavailable options.
 * @param props - The current selection, available choices and form handlers
 * @returns The usage selector and any loading error
 */
function UsageSelect({
  disabled,
  usageTypes,
  onRetryUsageTypes,
  showErrors,
  usageError,
  value,
  onChange,
}: UsageSelectProps) {
  const { t } = useTranslation();
  const loading = usageTypes === undefined;
  const hasOptions = Boolean(usageTypes?.length);
  const missingUsage = showErrors && Boolean(usageError);

  return (
    <>
      {!loading && !hasOptions && (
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
        disabled={disabled || !hasOptions}
        error={missingUsage}
        fullWidth
        helperText={
          loading ? t('permit.usage.loading') : missingUsage && usageError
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
    </>
  );
}

/**
 * Shows the map and local area editor while retaining the current usage details.
 * @param props - The local area state, usage details and change handler
 * @returns The usage step with its area editor
 */
export function UsageDetailsPage({
  areas: { load, state, dispatch, createArea, updateArea, deleteArea },
  usageTypes,
  onRetryUsageTypes,
  showErrors,
  usageDescriptionError,
  usageError,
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

  const disabled = !canEditAreas(load.application.status);

  return (
    <Box sx={{ display: 'grid', gap: 5 }}>
      <UsageSelect
        disabled={disabled}
        onChange={onChange}
        onRetryUsageTypes={onRetryUsageTypes}
        showErrors={showErrors}
        usageError={usageError}
        usageTypes={usageTypes}
        value={value}
      />
      {(value.usage === 'Other' || value.usage === 'Andet') && (
        <TextField
          disabled={disabled}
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
        deleteArea={deleteArea}
        dispatch={(action) =>
          dispatch(
            action.type === 'change' &&
              (action.field === 'startDate' || action.field === 'endDate')
              ? { ...action, originalDate: value[action.field] }
              : action,
          )
        }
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
