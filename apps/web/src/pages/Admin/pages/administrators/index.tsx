import { Button } from '@mui/material';
import { type ReactElement, useState } from 'react';
import { getAdminAdministrators } from '../../../../api/admin.api.js';
import AdminList from '../../admin-list.js';
import Overview from '../../overview.js';
import CreateAdministratorDialog from './create-administrator-dialog.js';

/**
 * Shows the available administrator actions.
 * @returns The administrator overview.
 */
export default function AdministratorsPage(): ReactElement {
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
   * Returns to the overview without changing the route.
   * @returns Nothing.
   */
  function closeDialog(): void {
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
      list={
        <AdminList
          columns={[
            { field: 'name', label: 'Navn' },
            { field: 'email', label: 'E-mail' },
          ]}
          key={revision}
          label="Administratorer"
          loadRows={getAdminAdministrators}
          rowKey="uuid"
        />
      }
      title="Administratorer"
    >
      <Button aria-haspopup="dialog" onClick={openDialog} variant="contained">
        Opret administrator
      </Button>
      {creating && (
        <CreateAdministratorDialog
          onClose={closeDialog}
          onSaved={refreshList}
        />
      )}
    </Overview>
  );
}
