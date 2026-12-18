import { Typography } from '@mui/material';
import type { ReactElement } from 'react';
import { getAdminCaseWorkers } from '../../../../api/admin.api.js';
import AdminList from '../../admin-list.js';
import Overview from '../../overview.js';

/**
 * Explains where caseworkers are managed.
 * @returns The caseworker overview.
 */
export default function AdminCaseworkersPage(): ReactElement {
  return (
    <Overview
      list={
        <AdminList
          columns={[
            { field: 'employeeNumber', label: 'Medarbejdernr.' },
            { field: 'name', label: 'Navn' },
            { field: 'municipalityId', label: 'Kommune-ID' },
            { field: 'phoneNumber', label: 'Telefon' },
            { field: 'email', label: 'E-mail' },
          ]}
          label="Sagsbehandlere"
          loadRows={getAdminCaseWorkers}
          rowKey="employeeNumber"
        />
      }
      title="Sagsbehandlere"
    >
      <Typography>Sagsbehandlere administreres for hver kommune.</Typography>
    </Overview>
  );
}
