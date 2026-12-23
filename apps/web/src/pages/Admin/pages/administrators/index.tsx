import { Button } from '@mui/material';
import { type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMatch, useNavigate } from 'react-router';
import { getAdminAdministrators } from '../../../../api/admin.api.js';
import { routePaths } from '../../../../app/route-paths.js';
import AdminList from '../../admin-list.js';
import Overview from '../../overview.js';
import CreateAdministratorDialog from './create-administrator-dialog.js';

/**
 * Shows the available administrator actions.
 * @returns The administrator overview.
 */
export default function AdministratorsPage(): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const isCreationRoute = useMatch(routePaths.createAdministrator) !== null;
  const [creating, setCreating] = useState(false);
  const [revision, setRevision] = useState(0);

  /**
   * Opens a blank creation dialog.
   * @returns Nothing.
   */
  function openDialog(): void {
    setCreating(true);
  }

  /**
   * Closes the dialog and restores the overview URL for direct links.
   * @returns Nothing.
   */
  function closeDialog(): void {
    if (isCreationRoute) {
      void navigate(routePaths.adminAdministrators, { replace: true });
    }
    setCreating(false);
  }

  /**
   * Reloads the list after a successful creation.
   * @returns Nothing.
   */
  function refreshList(): void {
    setRevision(revision + 1);
  }

  return (
    <Overview
      action={
        <Button aria-haspopup="dialog" onClick={openDialog} variant="contained">
          {t('admin.createAdministrator.title')}
        </Button>
      }
      list={
        <AdminList
          columns={[
            { field: 'name', label: t('contacts.fields.name') },
            { field: 'email', label: t('contacts.fields.email') },
          ]}
          key={revision}
          label={t('admin.administrators')}
          loadRows={getAdminAdministrators}
          rowKey="uuid"
        />
      }
      title={t('admin.administrators')}
    >
      {(creating || isCreationRoute) && (
        <CreateAdministratorDialog
          onClose={closeDialog}
          onSaved={refreshList}
        />
      )}
    </Overview>
  );
}
