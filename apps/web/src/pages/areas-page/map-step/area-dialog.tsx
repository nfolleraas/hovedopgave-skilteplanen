import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
} from '@mui/material';
import { type ReactElement, type SubmitEvent, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getApiErrorCode } from '../../../api/client.api.js';
import type { RoadDialogProps } from '../../../components/ui/map/DataforsyningenMap';
import { focusById } from '../../../utils/focus-by-id.js';
import { validateHouseNumberRange } from '../../../utils/validateHouseNumberRange.js';
import {
  emptyAreaFormValues,
  getAreaFieldSet,
  toAreaInput,
  validateArea,
} from '../area-validation.js';
import { AreaForm } from '../areas-step/area-form.js';
import type { MapStepProps } from './map-step.js';

interface AreaDialogProps extends Omit<MapStepProps, 'addManuallyDisabled'> {
  map?: RoadDialogProps;
  onClose: () => void;
}

/**
 * Collects an area and the permit details needed for either road source.
 * @param props - The permit, optional map suggestion and creation handlers
 * @returns The area creation dialog
 */
export function AreaDialog({
  application,
  createArea,
  usageDetails,
  map,
  onAreaCreated,
  onClose,
}: AreaDialogProps): ReactElement {
  const { t } = useTranslation();
  const id = useId();
  const location = map?.suggestedLocation;
  const [values, setValues] = useState({
    ...emptyAreaFormValues,
    city: location?.city ?? '',
    roadName: location?.road ?? '',
    postalCode: location?.postalCode ?? '',
    houseNumberFrom: location?.houseNumberFrom ?? '',
    houseNumberTo: location?.houseNumberTo ?? '',
    startDate: '',
    endDate: '',
  });
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [saveError, setSaveError] = useState('');
  const errors = validateArea(application.type, values, { includeRoad: true });
  const numbers = validateHouseNumberRange(values, t);
  const cancel = map?.onClose ?? onClose;

  /**
   * Validates the form before creating the area and confirming a drawn road.
   * @param event - The form submission
   * @returns A promise that resolves after saving or reporting an error
   */
  async function submit(event: SubmitEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    event.stopPropagation();
    if (saving) return;
    setSubmitted(true);
    const invalid = Object.entries({
      ...errors,
      houseNumberFrom: numbers.houseNumberFrom ?? errors.houseNumberFrom,
      houseNumberTo: numbers.houseNumberTo ?? errors.houseNumberTo,
    }).find(([, message]) => message);
    if (invalid) {
      focusById(`${id}-${invalid[0]}`);
      return;
    }
    setSaving(true);
    setSaveError('');
    try {
      const area = await createArea({
        ...toAreaInput(application.type, values, { includeRoad: true }),
        isManual: !map,
      });
      onAreaCreated(area, {
        ...usageDetails,
        startDate: values.startDate,
        endDate: values.endDate,
        road: values.roadName.trim(),
        postalCode: values.postalCode.trim(),
        houseNumberFrom: values.houseNumberFrom.trim(),
        houseNumberTo: values.houseNumberTo.trim(),
        locationDescription: values.alternativeDescription.trim(),
        city: values.city.trim(),
      });
      if (map) map.onConfirm();
      else onClose();
    } catch (error) {
      setSaveError(
        getApiErrorCode(error) === 'APPLICATION_NOT_EDITABLE'
          ? t('areas.notEditable')
          : t('areas.saveError'),
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      aria-labelledby={`${id}-title`}
      container={map?.container}
      fullWidth
      maxWidth="md"
      onClose={saving ? undefined : cancel}
      open
    >
      <DialogTitle id={`${id}-title`}>
        {t('mapStep.roadDialogTitle')}
      </DialogTitle>
      <DialogContent dividers>
        <Box
          component="form"
          id={id}
          noValidate
          onSubmit={submit}
          sx={{ display: 'grid', gap: 2 }}
        >
          <AreaForm
            disabled={saving}
            errors={errors}
            fieldSet={getAreaFieldSet(application.type)}
            houseNumberErrors={numbers}
            idPrefix={id}
            menuContainer={map?.container}
            onChange={(field, value) =>
              setValues((current) => ({ ...current, [field]: value }))
            }
            roadEditable
            showAllErrors={submitted}
            values={values}
          />
          {saveError && <Alert severity="error">{saveError}</Alert>}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button disabled={saving} onClick={cancel} variant="outlined">
          {t('areas.cancel')}
        </Button>
        <Button disabled={saving} form={id} type="submit" variant="contained">
          {t('areas.save')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
