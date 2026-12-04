import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  dialogTitleClasses,
  MenuItem,
  TextField,
} from '@mui/material';
import { type SubmitEvent, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RoadOwnership } from '../../../constants/domain-enums.js';
import { focusById } from '../../../utils/focus-by-id.js';
import type { UsageDetails } from '../../application-page/create-road-permit/formTypes';
import { getUsageTypes } from '../../application-page/create-road-permit/permitOptions';
import { validateUsageDetails } from '../../application-page/create-road-permit/validation';
import { areaFieldLabelKeys, roadOwnershipLabelKeys } from '../area-labels.js';

/** The road of a new area together with the usage details of the permit. */
export type RoadAreaValues = UsageDetails & {
  roadOwnership: RoadOwnership | '';
};

type RoadAreaField = keyof RoadAreaValues;

// The order the fields are shown in, so focus moves to the first error.
const fieldOrder: RoadAreaField[] = [
  'road',
  'houseNumberFrom',
  'houseNumberTo',
  'postalCode',
  'city',
  'roadOwnership',
  'usage',
  'startDate',
  'endDate',
];

interface RoadAreaDialogProps {
  /** Keeps the dialog inside the map while the map is in fullscreen. */
  container?: () => HTMLElement | null;
  initialValues: RoadAreaValues;
  onClose: () => void;
  /** Saves the road as an area. Resolves with an error message on failure. */
  onSave: (values: RoadAreaValues) => Promise<string | null>;
}

/**
 * Lets the user review the road chosen on the map or in the search, choose
 * its ownership and fill in the usage details before it becomes an area.
 * @param props - The container, the prefilled values and the handlers
 * @returns The rendered dialog
 */
export function RoadAreaDialog({
  container,
  initialValues,
  onClose,
  onSave,
}: RoadAreaDialogProps) {
  const { t } = useTranslation();
  const idPrefix = useId();
  const titleId = `${idPrefix}-title`;
  /**
   * Builds the element ID of a dialog field.
   * @param field - The dialog field
   * @returns The unique ID
   */
  const fieldId = (field: RoadAreaField) => `${idPrefix}-${field}`;
  const usageTypes = getUsageTypes(t);
  const [values, setValues] = useState(initialValues);
  const [submitted, setSubmitted] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const errors: Partial<Record<RoadAreaField, string>> = {
    ...validateUsageDetails(values, t),
    roadOwnership: values.roadOwnership
      ? undefined
      : t('mapStep.ownershipRequired'),
  };
  /**
   * Gets the error to show for a field. Errors show after a save attempt.
   * @param field - The dialog field
   * @returns The error text, or undefined
   */
  const errorFor = (field: RoadAreaField) =>
    submitted ? errors[field] : undefined;
  const roadHint =
    !initialValues.road && !values.road
      ? t('permit.map.roadSelection.enterName')
      : undefined;
  const numbersMissing =
    !initialValues.houseNumberFrom &&
    !initialValues.houseNumberTo &&
    !values.houseNumberFrom &&
    !values.houseNumberTo;

  /** Updates one field of the form. */
  function change(field: RoadAreaField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  /** Focuses the first invalid field, or saves the trimmed values. */
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;
    setSubmitted(true);
    const invalidField = fieldOrder.find((field) => errors[field]);
    if (invalidField) {
      focusById(fieldId(invalidField));
      return;
    }

    setIsSaving(true);
    setSaveError(null);
    try {
      const error = await onSave({
        ...values,
        road: values.road.trim(),
        houseNumberFrom: values.houseNumberFrom.trim(),
        houseNumberTo: values.houseNumberTo.trim(),
        postalCode: values.postalCode.trim(),
        city: values.city.trim(),
        locationDescription: values.locationDescription.trim(),
      });
      // On success the dialog closes, so only a failure shows a message.
      if (error) setSaveError(error);
    } finally {
      setIsSaving(false);
    }
  }

  const twoColumns = {
    display: 'grid',
    gap: 2,
    gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' },
  };

  return (
    <Dialog
      aria-labelledby={titleId}
      container={container}
      fullWidth
      maxWidth="sm"
      onClose={() => {
        if (!isSaving) onClose();
      }}
      open
    >
      <Box component="form" noValidate onSubmit={submit}>
        <DialogTitle id={titleId}>{t('mapStep.roadDialogTitle')}</DialogTitle>
        <DialogContent
          sx={{
            display: 'grid',
            gap: 2,
            px: '26px',
            [`.${dialogTitleClasses.root} + &`]: { pt: '11px' },
          }}
        >
          <TextField
            autoFocus
            error={Boolean(errorFor('road'))}
            helperText={
              errorFor('road') ||
              (roadHint && <span role="status">{roadHint}</span>)
            }
            id={fieldId('road')}
            label={t('permit.usage.road')}
            name="road"
            onChange={(event) => change('road', event.target.value)}
            required
            value={values.road}
          />
          <Box sx={twoColumns}>
            <TextField
              error={Boolean(errorFor('houseNumberFrom'))}
              helperText={
                errorFor('houseNumberFrom') ||
                (numbersMissing && t('permit.map.roadSelection.numbersMissing'))
              }
              id={fieldId('houseNumberFrom')}
              label={t('permit.usage.houseNumberFrom')}
              name="houseNumberFrom"
              onChange={(event) =>
                change('houseNumberFrom', event.target.value)
              }
              required={Boolean(values.houseNumberTo.trim())}
              value={values.houseNumberFrom}
            />
            <TextField
              error={Boolean(errorFor('houseNumberTo'))}
              helperText={errorFor('houseNumberTo')}
              id={fieldId('houseNumberTo')}
              label={t('permit.usage.houseNumberTo')}
              name="houseNumberTo"
              onChange={(event) => change('houseNumberTo', event.target.value)}
              value={values.houseNumberTo}
            />
            <TextField
              error={Boolean(errorFor('postalCode'))}
              helperText={errorFor('postalCode')}
              id={fieldId('postalCode')}
              label={t('permit.usage.postalCode')}
              name="postalCode"
              onChange={(event) => change('postalCode', event.target.value)}
              required
              slotProps={{ htmlInput: { inputMode: 'numeric' } }}
              value={values.postalCode}
            />
            <TextField
              error={Boolean(errorFor('city'))}
              helperText={errorFor('city')}
              id={fieldId('city')}
              label={t('permit.usage.city')}
              name="city"
              onChange={(event) => change('city', event.target.value)}
              required
              value={values.city}
            />
            <TextField
              error={Boolean(errorFor('roadOwnership'))}
              helperText={errorFor('roadOwnership')}
              id={fieldId('roadOwnership')}
              label={t(areaFieldLabelKeys.roadOwnership)}
              name="roadOwnership"
              onChange={(event) => change('roadOwnership', event.target.value)}
              required
              select
              // In fullscreen only the map is shown, so the menu opens there too.
              slotProps={{ select: { MenuProps: { container } } }}
              value={values.roadOwnership}
            >
              {Object.values(RoadOwnership).map((ownership) => (
                <MenuItem key={ownership} value={ownership}>
                  {t(roadOwnershipLabelKeys[ownership])}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              error={Boolean(errorFor('usage'))}
              helperText={errorFor('usage')}
              id={fieldId('usage')}
              label={t('permit.usage.label')}
              name="usage"
              onChange={(event) => change('usage', event.target.value)}
              required
              select
              // In fullscreen only the map is shown, so the menu opens there too.
              slotProps={{ select: { MenuProps: { container } } }}
              value={values.usage}
            >
              <MenuItem disabled value="">
                {t('permit.usage.choose')}
              </MenuItem>
              {Object.entries(usageTypes).map(([usage, label]) => (
                <MenuItem key={usage} value={usage}>
                  {label}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              error={Boolean(errorFor('startDate'))}
              helperText={errorFor('startDate')}
              id={fieldId('startDate')}
              label={t('permit.usage.startDate')}
              name="startDate"
              onChange={(event) => change('startDate', event.target.value)}
              required
              slotProps={{ inputLabel: { shrink: true } }}
              type="date"
              value={values.startDate}
            />
            <TextField
              error={Boolean(errorFor('endDate'))}
              helperText={errorFor('endDate')}
              id={fieldId('endDate')}
              label={t('permit.usage.endDate')}
              name="endDate"
              onChange={(event) => change('endDate', event.target.value)}
              required
              slotProps={{
                inputLabel: { shrink: true },
                htmlInput: { min: values.startDate || undefined },
              }}
              type="date"
              value={values.endDate}
            />
          </Box>
          <TextField
            id={fieldId('locationDescription')}
            label={t('permit.usage.locationDescription')}
            minRows={2}
            multiline
            name="locationDescription"
            onChange={(event) =>
              change('locationDescription', event.target.value)
            }
            // The description is saved on the area, which allows 500 characters.
            slotProps={{ htmlInput: { maxLength: 500 } }}
            value={values.locationDescription}
          />
          {saveError && (
            <Alert role="alert" severity="error">
              {saveError}
            </Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button disabled={isSaving} onClick={onClose}>
            {t('permit.actions.cancel')}
          </Button>
          <Button disabled={isSaving} type="submit" variant="contained">
            {t('areas.save')}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
