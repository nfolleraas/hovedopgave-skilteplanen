import { Button } from '@mui/material';
import { type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getAdminMunicipalities } from '../../../../api/admin.api.js';
import AdminList from '../../admin-list.js';
import Overview from '../../overview.js';
import CreateMunicipalityDialog from './create-municipality-dialog.js';

/**
 * Displays the configured municipalities and the creation dialog.
 * @returns The municipality overview.
 */
export default function MunicipalitiesPage(): ReactElement {
  const { t } = useTranslation();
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
      action={
        <Button aria-haspopup="dialog" onClick={openDialog} variant="contained">
          {t('municipality.create.title')}
        </Button>
      }
      list={
        <AdminList
          columns={[
            { field: 'id', label: t('admin.id') },
            { field: 'name', label: t('admin.municipality') },
            { field: 'region', label: t('municipality.create.region') },
            { field: 'email', label: t('contacts.fields.email') },
            { field: 'phoneNumber', label: t('admin.phone') },
          ]}
          key={revision}
          label={t('admin.municipalities')}
          loadRows={getAdminMunicipalities}
          rowKey="id"
        />
      }
      title={t('admin.municipalities')}
    >
      {creating && (
        <CreateMunicipalityDialog onClose={closeDialog} onSaved={refreshList} />
      )}
    </Overview>
  );
}
