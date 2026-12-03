import { Button } from '@mui/material';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Presents the login link for the configured municipality.
 * @returns The municipal login choice.
 */
export function MunicipalityLogin(): ReactElement {
  const { t } = useTranslation();

  return (
    <Button href="/api/auth/municipality/start" variant="outlined">
      {t('login.odense')}
    </Button>
  );
}
