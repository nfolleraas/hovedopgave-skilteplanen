import { Typography } from '@mui/material';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { getAdminCaseWorkers } from '../../../../api/admin.api.js';
import AdminList from '../../admin-list.js';
import Overview from '../../overview.js';

/**
 * Explains where caseworkers are managed.
 * @returns The caseworker overview.
 */
export default function AdminCaseworkersPage(): ReactElement {
  const { t } = useTranslation();
  return (
    <Overview
      list={
        <AdminList
          columns={[
            { field: 'employeeNumber', label: t('admin.employeeNumber') },
            { field: 'name', label: t('contacts.fields.name') },
            { field: 'municipalityId', label: t('admin.municipalityId') },
            { field: 'phoneNumber', label: t('admin.phone') },
            { field: 'email', label: t('contacts.fields.email') },
            {
              field: 'isSuperUser',
              label: t('caseworker.management.superUser'),
            },
          ]}
          label={t('admin.caseworkers')}
          loadRows={getAdminCaseWorkers}
          rowKey="employeeNumber"
        />
      }
      title={t('admin.caseworkers')}
    >
      <Typography>{t('admin.caseworkerHelp')}</Typography>
    </Overview>
  );
}
