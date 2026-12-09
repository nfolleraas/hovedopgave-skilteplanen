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
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  getMunicipalities,
  type Municipality,
} from '../../api/municipalities.api.js';
import AdminLayout from '../../components/layout/app-shell/admin-layout.js';
import CreateCaseWorkerForm from '../case-workers-page/components/create-case-worker-form.js';

/**
 * Lets the administrator select a saved municipality and create its first superuser.
 * @returns The existing municipalities page
 */
export default function AdminMunicipalitiesPage(): ReactElement {
  const { t } = useTranslation();
  const [municipalityChoices, setMunicipalityChoices] =
    useState<Municipality[]>();
  const [selectedMunicipality, setSelectedMunicipality] =
    useState<Municipality | null>(null);
  const [loadingChoices, setLoadingChoices] = useState(true);
  const [choicesFailed, setChoicesFailed] = useState(false);
  const [showSuperUserForm, setShowSuperUserForm] = useState(false);
  const [superUserCreated, setSuperUserCreated] = useState(false);

  useEffect(
    /**
     * Loads municipality choices when the page opens or the administrator retries.
     * @returns A cleanup function while a request is active
     */
    () => {
      if (!loadingChoices) return;
      const controller = new AbortController();
      /**
       * Loads the picker options and reports errors while the page is mounted.
       * @returns A promise that resolves after loading the choices
       */
      async function loadChoices(): Promise<void> {
        try {
          const choices = await getMunicipalities(controller.signal);
          if (!controller.signal.aborted) setMunicipalityChoices(choices);
        } catch {
          if (!controller.signal.aborted) setChoicesFailed(true);
        } finally {
          if (!controller.signal.aborted) setLoadingChoices(false);
        }
      }
      void loadChoices();
      /**
       * Cancels the request when the administrator leaves the page.
       * @returns Nothing
       */
      return () => controller.abort();
    },
    [loadingChoices],
  );

  /**
   * Requests the municipality list again after a loading error.
   * @returns Nothing
   */
  function retryMunicipalities(): void {
    setLoadingChoices(true);
    setChoicesFailed(false);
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
  }

  return (
    <AdminLayout>
      <title>{t('admin.existingMunicipalities')}</title>
      <Box sx={{ width: '100%', maxWidth: 1040, mx: 'auto' }}>
        <Typography component="h1" sx={{ mb: 4, fontWeight: 600 }} variant="h4">
          {t('admin.existingMunicipalities')}
        </Typography>
        <Stack spacing={2}>
          {municipalityChoices ? (
            <>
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
                onChange={selectMunicipality}
                options={municipalityChoices}
                renderInput={
                  /**
                   * Labels the searchable municipality picker.
                   * @param params - The attributes supplied by Autocomplete
                   * @returns The labelled search field
                   */
                  (params) => (
                    <TextField
                      {...params}
                      label={t('municipality.create.existingMunicipality')}
                    />
                  )
                }
                value={selectedMunicipality}
              />
              {superUserCreated ? (
                <Alert severity="success">
                  {t('municipality.create.superUserCreated')}
                </Alert>
              ) : (
                <Button
                  disabled={!selectedMunicipality}
                  onClick={openSuperUserForm}
                  sx={{ alignSelf: 'flex-end' }}
                  variant="contained"
                >
                  {t('municipality.create.firstSuperUser')}
                </Button>
              )}
            </>
          ) : loadingChoices ? (
            <Typography role="status">
              {t('municipality.create.loadingMunicipalities')}
            </Typography>
          ) : (
            <>
              {choicesFailed && (
                <Alert severity="error">
                  {t('municipality.create.municipalityListFailed')}
                </Alert>
              )}
              <Button
                disabled={loadingChoices}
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
      </Box>
    </AdminLayout>
  );
}
