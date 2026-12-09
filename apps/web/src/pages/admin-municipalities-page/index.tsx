import { Alert, Box, Button, Stack, Typography } from '@mui/material';
import type { ReactElement } from 'react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import AdminLayout from '../../components/layout/app-shell/admin-layout.js';
import type { Municipality } from '../../types/municipality.types.js';
import CreateCaseWorkerForm from '../case-workers-page/components/create-case-worker-form.js';
import MunicipalityCreateForm from './municipality-create-form.js';

/**
 * Shows the administrator’s municipality form and the result of a successful save.
 * @returns The municipality creation page
 */
export default function CreateMunicipalityPage(): ReactElement {
  const { t } = useTranslation();
  const [municipality, setMunicipality] = useState<Municipality>();

  /**
   * Returns to a blank form to create another municipality.
   * @returns Nothing
   */
  function createAnother(): void {
    setMunicipality(undefined);
  }

  return (
    <AdminLayout>
      <title>{t('municipality.create.title')}</title>
      <Box
        aria-labelledby="create-municipality-heading"
        component="section"
        sx={{ width: '100%', maxWidth: 1040, mx: 'auto' }}
      >
        <Typography
          component="h1"
          id="create-municipality-heading"
          sx={{ mb: 4, fontWeight: 600 }}
          variant="h4"
        >
          {t('municipality.create.title')}
        </Typography>
        {municipality ? (
          <MunicipalityCreated
            municipality={municipality}
            onCreateAnother={createAnother}
          />
        ) : (
          <MunicipalityCreateForm onCreated={setMunicipality} />
        )}
      </Box>
    </AdminLayout>
  );
}

/**
 * Displays the saved municipality and offers to create its first superuser.
 * @param props - The saved municipality and the action to start another creation
 * @returns The creation confirmation and optional superuser dialog
 */
function MunicipalityCreated({
  municipality,
  onCreateAnother,
}: {
  municipality: Municipality;
  onCreateAnother: () => void;
}): ReactElement {
  const { t } = useTranslation();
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
          <Typography component="h2" variant="h6">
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
            <Button onClick={openSuperUserForm} variant="contained">
              {t('municipality.create.firstSuperUser')}
            </Button>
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
