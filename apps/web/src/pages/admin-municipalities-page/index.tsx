import { Box, Divider, Stack, Typography } from '@mui/material';
import { type ReactElement, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { Await, useLoaderData } from 'react-router';
import AdminLayout from '../../components/layout/app-shell/admin-layout.js';
import type {
  loadAdminMunicipalities,
  MunicipalitySetupChoices,
} from './admin-municipalities.loader.js';
import MunicipalityCreation from './municipality-creation.js';
import MunicipalityOverview from './municipality-overview.js';

/**
 * Combines municipality creation and first-superuser setup on one admin page.
 * @returns The municipality administration page
 */
export default function AdminMunicipalitiesPage(): ReactElement {
  const { t } = useTranslation();
  const { choices } = useLoaderData<typeof loadAdminMunicipalities>();

  return (
    <AdminLayout>
      <title>{t('admin.municipalities')}</title>
      <Stack spacing={4} sx={{ width: '100%', maxWidth: 1040, mx: 'auto' }}>
        <Typography component="h1" sx={{ fontWeight: 600 }} variant="h4">
          {t('admin.municipalities')}
        </Typography>
        <Box
          aria-labelledby="municipality-superuser-heading"
          component="section"
        >
          <Typography
            component="h2"
            id="municipality-superuser-heading"
            sx={{ mb: 3 }}
            variant="h5"
          >
            {t('admin.municipalityOverview')}
          </Typography>
          <Suspense
            fallback={
              <Typography role="status">
                {t('municipality.create.loadingMunicipalities')}
              </Typography>
            }
          >
            <Await resolve={choices}>
              {
                /**
                 * Renders the setup picker when its data is ready.
                 * @param result - The loaded municipality choices or a failure status
                 * @returns The municipality setup controls
                 */
                (result: MunicipalitySetupChoices) => (
                  <MunicipalityOverview result={result} />
                )
              }
            </Await>
          </Suspense>
        </Box>
        <Divider />
        <MunicipalityCreation choices={choices} />
      </Stack>
    </AdminLayout>
  );
}
