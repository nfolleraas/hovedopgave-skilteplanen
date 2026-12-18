import { Button } from '@mui/material';
import { type ReactElement, useState } from 'react';
import { getAdminMunicipalities } from '../../../../api/admin.api.js';
import AdminList from '../../admin-list.js';
import Overview from '../../overview.js';
import CreateMunicipalityDialog from './create-municipality-dialog.js';

/**
 * Displays the configured municipalities and the creation dialog.
 * @returns The municipality overview.
 */
export default function MunicipalitiesPage(): ReactElement {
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
            { field: 'id', label: 'ID' },
            { field: 'name', label: 'Kommune' },
            { field: 'region', label: 'Region' },
            { field: 'email', label: 'E-mail' },
            { field: 'phoneNumber', label: 'Telefon' },
          ]}
          key={revision}
          label="Kommuner"
          loadRows={getAdminMunicipalities}
          rowKey="id"
        />
      }
      title="Kommuner"
    >
      <Button aria-haspopup="dialog" onClick={openDialog} variant="contained">
        Opret kommune
      </Button>
      {creating && (
        <CreateMunicipalityDialog onClose={closeDialog} onSaved={refreshList} />
      )}
    </Overview>
  );
}
