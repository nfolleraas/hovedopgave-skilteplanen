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
import { useLoaderData, useRevalidator } from 'react-router';
import type { Municipality } from '../../api/municipalities.api.js';
import AdminLayout from '../../components/layout/app-shell/admin-layout.js';
import CreateCaseWorkerForm from '../case-workers-page/components/create-case-worker-form.js';
import type { loadAdminMunicipalities } from './admin-municipalities.loader.js';

/**
 * Lets the administrator select a saved municipality and create its first superuser.
 * @returns The existing municipalities page
 */
export default function AdminMunicipalitiesPage(): ReactElement {
  const { t } = useTranslation();
  const result = useLoaderData<typeof loadAdminMunicipalities>();
  const municipalityChoices = Array.isArray(result) ? result : undefined;
  const { revalidate, state } = useRevalidator();
  const [selectedMunicipalityId, setSelectedMunicipalityId] =
    useState<number>();
  const selectedMunicipality =
    municipalityChoices?.find(
      /**
       * Keeps the selection only while the municipality is eligible.
       * @param municipality - An eligible municipality
       * @returns Whether it matches the selected municipality
       */
      (municipality) => municipality.id === selectedMunicipalityId,
    ) ?? null;
  const [showSuperUserForm, setShowSuperUserForm] = useState(false);
  const [superUserCreated, setSuperUserCreated] = useState(false);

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
    setSelectedMunicipalityId(municipality?.id);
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
    setSelectedMunicipalityId(undefined);
    setSuperUserCreated(true);
    void revalidate();
  }

  return (
    <AdminLayout>
      <title>{t('admin.municipalitiesWithoutSuperUser')}</title>
      <Box sx={{ width: '100%', maxWidth: 1040, mx: 'auto' }}>
        <Typography component="h1" sx={{ mb: 4, fontWeight: 600 }} variant="h4">
          {t('admin.municipalitiesWithoutSuperUser')}
        </Typography>
        <Stack spacing={2}>
          {superUserCreated && (
            <Alert severity="success">
              {t('municipality.create.superUserCreated')}
            </Alert>
          )}
          {municipalityChoices?.length ? (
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
                      label={t('municipality.create.selectMunicipality')}
                    />
                  )
                }
                value={selectedMunicipality}
              />
              <Button
                disabled={!selectedMunicipality || state === 'loading'}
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
              {t('municipality.create.noMunicipalitiesWithoutSuperUser')}
            </Typography>
          ) : (
            <>
              <Alert severity="error">
                {result === 'unavailable'
                  ? t('municipality.create.superUserUnavailable')
                  : t('municipality.create.municipalityListFailed')}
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
      </Box>
    </AdminLayout>
  );
}
