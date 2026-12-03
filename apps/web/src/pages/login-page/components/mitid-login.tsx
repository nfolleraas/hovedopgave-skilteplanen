import { Button, Stack } from '@mui/material';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Presents the private and business MitID login links.
 * @returns The MitID login choices.
 */
export function MitidLogin(): ReactElement {
  const { t } = useTranslation();

  return (
    <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
      <Button href="/api/auth/mitid/private/start" variant="outlined">
        {t('login.private')}
      </Button>
      <Button href="/api/auth/mitid/business/start" variant="outlined">
        {t('login.business')}
      </Button>
    </Stack>
  );
}
