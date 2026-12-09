import { Alert, Box, Button, Stack, Typography } from '@mui/material';
import type { ReactElement } from 'react';
import { Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Await, useRevalidator } from 'react-router';
import type { Municipality } from '../../types/municipality.types.js';
import CreateCaseWorkerForm from '../case-workers-page/components/create-case-worker-form.js';
import type { MunicipalitySetupChoices } from './admin-municipalities.loader.js';
import MunicipalityCreateForm from './municipality-create-form.js';

/**
 * Shows the administrator’s municipality form and the result of a successful save.
 * @param props - The municipality overview request used to check setup status
 * @returns The municipality creation section
 */
export default function MunicipalityCreation({
  choices,
}: {
  choices: Promise<MunicipalitySetupChoices>;
}): ReactElement {
  const { t } = useTranslation();
  const [municipality, setMunicipality] = useState<Municipality>();
  const { revalidate } = useRevalidator();

  /**
   * Displays the saved municipality and refreshes the eligible choices.
   * @param saved - The municipality returned by the API
   * @returns Nothing
   */
  function showCreatedMunicipality(saved: Municipality): void {
    setMunicipality(saved);
    void revalidate();
  }

  /**
   * Returns to a blank form to create another municipality.
   * @returns Nothing
   */
  function createAnother(): void {
    setMunicipality(undefined);
  }

  return (
    <Box aria-labelledby="create-municipality-heading" component="section">
      <Typography
        component="h2"
        id="create-municipality-heading"
        sx={{ mb: 3 }}
        variant="h5"
      >
        {t('municipality.create.title')}
      </Typography>
      {municipality ? (
        <MunicipalityCreated
          choices={choices}
          municipality={municipality}
          onCreateAnother={createAnother}
        />
      ) : (
        <MunicipalityCreateForm onCreated={showCreatedMunicipality} />
      )}
    </Box>
  );
}

/**
 * Displays the saved municipality and offers to create its first superuser.
 * @param props - The saved municipality, setup status and action to start another creation
 * @returns The creation confirmation and optional superuser dialog
 */
function MunicipalityCreated({
  choices,
  municipality,
  onCreateAnother,
}: {
  choices: Promise<MunicipalitySetupChoices>;
  municipality: Municipality;
  onCreateAnother: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const { revalidate, state } = useRevalidator();
  const [showSuperUserForm, setShowSuperUserForm] = useState(false);
  const [superUserCreated, setSuperUserCreated] = useState(false);

  /**
   * Opens the caseworker form for the just-created municipality.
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

  const municipalityDetails = (
    <Box>
      <Typography>{municipality.region}</Typography>
      <Typography>{municipality.email}</Typography>
      <Typography>{municipality.phoneNumber}</Typography>
      <Typography>
        {municipality.address.street} {municipality.address.houseNumber},{' '}
        {municipality.address.postalCode} {municipality.address.city}
      </Typography>
    </Box>
  );

  return (
    <>
      <Stack spacing={3}>
        <Alert severity="success">{t('municipality.create.success')}</Alert>
        <Box>
          <Typography component="h3" variant="h6">
            {municipality.name}
          </Typography>
          {municipalityDetails}
        </Box>
        {superUserCreated && (
          <Alert severity="success">
            {t('municipality.create.superUserCreated')}
          </Alert>
        )}
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={2}
          sx={{ justifyContent: 'flex-end' }}
        >
          <Button onClick={onCreateAnother} variant="outlined">
            {t('municipality.create.createAnother')}
          </Button>
          {!superUserCreated && (
            <Suspense fallback={null}>
              <Await resolve={choices}>
                {
                  /**
                   * Enables setup only when the saved municipality is eligible.
                   * @param result - The current municipality overview
                   * @returns The first-superuser action or confirmation of existing access
                   */
                  (result: MunicipalitySetupChoices) => {
                    const eligibleIds = result?.eligibleIds;
                    if (
                      Array.isArray(eligibleIds) &&
                      !eligibleIds.includes(municipality.id)
                    ) {
                      return null;
                    }
                    return (
                      <Button
                        disabled={
                          state === 'loading' || !Array.isArray(eligibleIds)
                        }
                        onClick={openSuperUserForm}
                        variant="contained"
                      >
                        {t('municipality.create.firstSuperUser')}
                      </Button>
                    );
                  }
                }
              </Await>
            </Suspense>
          )}
        </Stack>
      </Stack>
      {showSuperUserForm && (
        <CreateCaseWorkerForm
          firstSuperUserMunicipalityId={municipality.id}
          municipalityDetails={municipalityDetails}
          municipalityName={municipality.name}
          onCancel={closeSuperUserForm}
          onSaved={confirmSuperUserCreation}
        />
      )}
    </>
  );
}
