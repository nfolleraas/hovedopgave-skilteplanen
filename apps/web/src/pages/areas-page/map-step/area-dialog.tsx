import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
} from '@mui/material';
import { type SubmitEvent, useId, useState } from 'react';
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
}: AreaDialogProps) {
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
    startDate: usageDetails.startDate,
    endDate: usageDetails.endDate,
  });
  const [submitted, setSubmitted] = useState(false);
  const [saveError, setSaveError] = useState('');
  const errors = validateArea(application.type, values, { includeRoad: true });
  const numbers = validateHouseNumberRange(values, t);
  const cancel = map?.onClose ?? onClose;

  /**
   * Validates the form before creating the area and confirming a drawn road.
   * @param event - The form submission
   * @returns Nothing after saving or reporting an error
   */
  function submit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    event.stopPropagation();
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
    try {
      const area = createArea({
        ...toAreaInput(application.type, values, { includeRoad: true }),
        isManual: !map,
      });
      onAreaCreated(area, {
        ...usageDetails,
        road: values.roadName.trim(),
        postalCode: values.postalCode.trim(),
        houseNumberFrom: values.houseNumberFrom.trim(),
        houseNumberTo: values.houseNumberTo.trim(),
        locationDescription: values.alternativeDescription.trim(),
        city: values.city.trim(),
        startDate: values.startDate,
        endDate: values.endDate,
      });
      if (map) map.onConfirm();
      else onClose();
    } catch (error) {
      setSaveError(
        getApiErrorCode(error) === 'APPLICATION_NOT_EDITABLE'
          ? t('areas.notEditable')
          : t('areas.saveError'),
      );
    }
  }

  return (
    <Dialog
      aria-labelledby={`${id}-title`}
      container={map?.container}
      fullWidth
      maxWidth="md"
      onClose={cancel}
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
            disabled={false}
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
        <Button onClick={cancel} variant="outlined">
          {t('areas.cancel')}
        </Button>
        <Button form={id} type="submit" variant="contained">
          {t('areas.save')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
