import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import PersonAddAlt1Icon from '@mui/icons-material/PersonAddAlt1';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import type { ReactElement, SyntheticEvent } from 'react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRevalidator } from 'react-router';
import type { Municipality } from '../../api/municipalities.api.js';
import CreateCaseWorkerForm from '../case-workers-page/components/create-case-worker-form.js';
import type { MunicipalitySetupChoices } from './admin-municipalities.loader.js';

/**
 * Lists municipalities with superuser status and offers first-superuser setup.
 * @param props - The current result from loading the overview
 * @returns The picker and first-superuser dialog
 */
export default function MunicipalityOverview({
  result,
}: {
  result: MunicipalitySetupChoices;
}): ReactElement {
  const { t } = useTranslation();
  const municipalityChoices = result?.municipalities;
  const { revalidate, state } = useRevalidator();
  const [selectedMunicipality, setSelectedMunicipality] =
    useState<Municipality | null>(null);
  const [showSuperUserForm, setShowSuperUserForm] = useState(false);
  const [superUserCreated, setSuperUserCreated] = useState(false);
  const eligibleIds = result?.eligibleIds;
  const canCreateSuperUser =
    selectedMunicipality !== null &&
    Array.isArray(eligibleIds) &&
    eligibleIds.includes(selectedMunicipality.id) &&
    !superUserCreated;

  /**
   * Reloads the municipality choices after a failed request.
   * @returns Nothing
   */
  function retryMunicipalities(): void {
    void revalidate();
  }

  /**
   * Selects the existing municipality that will receive its first superuser.
   * @param event - The selection event
   * @param municipality - The selected municipality, if any
   * @returns Nothing
   */
  function selectMunicipality(
    _event: SyntheticEvent,
    municipality: Municipality | null,
  ): void {
    setSelectedMunicipality(municipality);
    setSuperUserCreated(false);
  }

  /**
   * Opens the caseworker form for the selected municipality.
   * @returns Nothing
   */
  function openSuperUserForm(): void {
    setShowSuperUserForm(true);
  }

  /**
   * Closes the caseworker form so the administrator can reopen it later.
   * @returns Nothing
   */
  function closeSuperUserForm(): void {
    setShowSuperUserForm(false);
  }

  /**
   * Confirms direct creation and closes the caseworker form.
   * @returns Nothing
   */
  function confirmSuperUserCreation(): void {
    closeSuperUserForm();
    setSuperUserCreated(true);
    void revalidate();
  }

  return (
    <>
      <Stack spacing={2}>
        {superUserCreated && (
          <Alert severity="success">
            {t('municipality.create.superUserCreated')}
          </Alert>
        )}
        <MunicipalityEligibilityMessage eligibleIds={eligibleIds} />
        {municipalityChoices?.length ? (
          <>
            <MunicipalityPicker
              eligibleIds={Array.isArray(eligibleIds) ? eligibleIds : undefined}
              municipalities={municipalityChoices}
              onChange={selectMunicipality}
              selected={selectedMunicipality}
            />
            {selectedMunicipality && Array.isArray(eligibleIds) && (
              <MunicipalitySuperUserStatus
                hasSuperUser={
                  superUserCreated ||
                  !eligibleIds.includes(selectedMunicipality.id)
                }
              />
            )}
            <Button
              disabled={!canCreateSuperUser || state === 'loading'}
              onClick={openSuperUserForm}
              sx={{ alignSelf: 'flex-end' }}
              variant="contained"
            >
              {t('municipality.create.firstSuperUser')}
            </Button>
          </>
        ) : state === 'loading' ? (
          <Typography role="status">
            {t('municipality.create.loadingMunicipalities')}
          </Typography>
        ) : municipalityChoices ? (
          <Typography role="status">
            {t('municipality.create.noMunicipalities')}
          </Typography>
        ) : (
          <>
            <Alert severity="error">
              {t('municipality.create.municipalityListFailed')}
            </Alert>
            <Button
              onClick={retryMunicipalities}
              sx={{ alignSelf: 'flex-start' }}
              variant="outlined"
            >
              {t('municipality.create.retryMunicipalityList')}
            </Button>
          </>
        )}
      </Stack>
      {showSuperUserForm && selectedMunicipality && (
        <CreateCaseWorkerForm
          firstSuperUserMunicipalityId={selectedMunicipality.id}
          municipalityName={selectedMunicipality.name}
          onCancel={closeSuperUserForm}
          onSaved={confirmSuperUserCreation}
        />
      )}
    </>
  );
}

/**
 * Explains when the municipality list cannot show superuser status.
 * @param props - The status of the eligibility request
 * @returns An alert when superuser status is unavailable
 */
function MunicipalityEligibilityMessage({
  eligibleIds,
}: {
  eligibleIds: NonNullable<MunicipalitySetupChoices>['eligibleIds'] | undefined;
}): ReactElement | null {
  const { t } = useTranslation();
  if (typeof eligibleIds !== 'string') return null;

  return (
    <Alert severity={eligibleIds === 'unavailable' ? 'info' : 'error'}>
      {eligibleIds === 'unavailable'
        ? t('municipality.create.superUserUnavailable')
        : t('municipality.create.municipalityListFailed')}
    </Alert>
  );
}

/**
 * Renders the searchable municipality options and their superuser status.
 * @param props - The municipality list, eligibility and current selection
 * @returns The searchable municipality picker
 */
function MunicipalityPicker({
  eligibleIds,
  municipalities,
  onChange,
  selected,
}: {
  eligibleIds?: number[];
  municipalities: Municipality[];
  onChange: (event: SyntheticEvent, municipality: Municipality | null) => void;
  selected: Municipality | null;
}): ReactElement {
  const { t } = useTranslation();

  return (
    <Autocomplete
      getOptionKey={
        /**
         * Distinguishes municipalities by their stored identifiers.
         * @param municipality - The municipality in the list
         * @returns Its identifier
         */
        (municipality) => municipality.id
      }
      getOptionLabel={
        /**
         * Displays a municipality by name.
         * @param municipality - The municipality in the list
         * @returns Its name
         */
        (municipality) => municipality.name
      }
      isOptionEqualToValue={
        /**
         * Matches a saved choice to its refreshed list entry.
         * @param option - The municipality in the current list
         * @param value - The selected municipality
         * @returns Whether they refer to the same municipality
         */
        (option, value) => option.id === value.id
      }
      onChange={onChange}
      options={municipalities}
      renderInput={
        /**
         * Labels the searchable municipality picker.
         * @param params - The attributes supplied by Autocomplete
         * @returns The labelled search field
         */
        (params) => (
          <TextField
            {...params}
            label={t('municipality.create.selectMunicipality')}
          />
        )
      }
      renderOption={
        /**
         * Renders the municipality name and its known superuser status.
         * @param options - The list item attributes and React key
         * @param municipality - The municipality shown in the picker
         * @returns The searchable municipality option
         */
        ({ key, ...optionProps }, municipality) => (
          <li {...optionProps} key={key}>
            <Stack
              direction="row"
              spacing={1}
              sx={{ alignItems: 'center', flexWrap: 'wrap' }}
            >
              <span>{municipality.name}</span>
              {eligibleIds !== undefined && (
                <MunicipalitySuperUserStatus
                  hasSuperUser={!eligibleIds.includes(municipality.id)}
                />
              )}
            </Stack>
          </li>
        )
      }
      value={selected}
    />
  );
}

/**
 * Shows an icon and a text label for the municipality’s superuser status.
 * @param props - Whether the municipality already has a superuser
 * @returns An accessible status label
 */
function MunicipalitySuperUserStatus({
  hasSuperUser,
}: {
  hasSuperUser: boolean;
}): ReactElement {
  const { t } = useTranslation();

  return (
    <Box
      component="span"
      sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}
    >
      {hasSuperUser ? (
        <CheckCircleOutlinedIcon color="success" fontSize="small" />
      ) : (
        <PersonAddAlt1Icon color="warning" fontSize="small" />
      )}
      <Typography component="span" variant="body2">
        {hasSuperUser
          ? t('municipality.create.hasSuperUser')
          : t('municipality.create.missingSuperUser')}
      </Typography>
    </Box>
  );
}
