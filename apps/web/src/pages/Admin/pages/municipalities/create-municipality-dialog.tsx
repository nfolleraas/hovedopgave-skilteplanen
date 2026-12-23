import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Typography,
} from '@mui/material';
import type { ReactElement } from 'react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Municipality } from '../../../../types/municipality.types.js';
import CreateCaseWorkerForm from '../../../case-workers-page/components/create-case-worker-form.js';
import MunicipalityCreateForm from './municipality-create-form.js';

/**
 * Moves focus to the confirmation heading as soon as it is mounted.
 * @param heading - The municipality confirmation heading
 * @returns Nothing
 */
function focusConfirmation(heading: HTMLHeadingElement | null): void {
  heading?.focus();
}

/**
 * Creates a municipality and offers the first superuser setup.
 * @param props - Dialog dismissal and list refresh callbacks.
 * @returns The municipality creation dialog.
 */
export default function CreateMunicipalityDialog({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const [municipality, setMunicipality] = useState<Municipality>();
  const [saving, setSaving] = useState(false);

  /**
   * Shows the confirmation and refreshes the underlying list.
   * @param saved - The newly created municipality.
   * @returns Nothing.
   */
  function confirmCreation(saved: Municipality): void {
    setMunicipality(saved);
    onSaved();
  }

  /**
   * Returns to a blank form to create another municipality.
   * @returns Nothing
   */
  function createAnother(): void {
    setMunicipality(undefined);
  }

  return (
    <Dialog
      aria-labelledby="create-municipality-heading"
      fullWidth
      maxWidth="md"
      onClose={saving ? undefined : onClose}
      open
    >
      <DialogTitle id="create-municipality-heading">
        {t('municipality.create.title')}
      </DialogTitle>
      <DialogContent dividers>
        {municipality ? (
          <MunicipalityCreated
            municipality={municipality}
            onCreateAnother={createAnother}
          />
        ) : (
          <MunicipalityCreateForm
            focusName
            onCancel={onClose}
            onCreated={confirmCreation}
            saving={saving}
            setSaving={setSaving}
          />
        )}
      </DialogContent>
      {municipality && (
        <DialogActions>
          <Button onClick={onClose}>{t('admin.close')}</Button>
        </DialogActions>
      )}
    </Dialog>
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
  const createAnotherButton = useRef<HTMLButtonElement>(null);

  useEffect(
    /**
     * Moves focus to the remaining action after the successful dialog closes.
     * @returns Nothing
     */
    () => {
      if (superUserCreated) createAnotherButton.current?.focus();
    },
    [superUserCreated],
  );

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
          <Typography
            component="h2"
            ref={focusConfirmation}
            tabIndex={-1}
            variant="h6"
          >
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
          <Button
            onClick={onCreateAnother}
            ref={createAnotherButton}
            variant="outlined"
          >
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
