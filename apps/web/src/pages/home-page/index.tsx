import { Box } from '@mui/material';
import { type ReactElement, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLoaderData } from 'react-router';
import { getCurrentUserName } from '../../api/current-user.api.js';
import type { AuthSession } from '../../types/auth.types.js';

/**
 * Welcomes the signed-in user without blocking the page on profile loading.
 * @returns The translated home page with a focusable heading.
 */
export default function HomePage(): ReactElement {
  const { t } = useTranslation();
  const session = useLoaderData<AuthSession>();
  const [greeting, setGreeting] = useState<{
    session: AuthSession;
    name: string | null;
  }>();
  const sameAccount =
    greeting?.session.actor === session.actor &&
    greeting?.session.subject === session.subject &&
    greeting?.session.tokenUse === session.tokenUse;
  const name = sameAccount ? greeting?.name : null;

  useEffect(() => {
    const controller = new AbortController();
    getCurrentUserName(session, controller.signal)
      .then((name) => {
        if (!controller.signal.aborted) setGreeting({ session, name });
      })
      .catch(() => {
        // Keep the last known name when this optional profile refresh fails.
      });
    return () => controller.abort();
  }, [session]);

  return (
    <Box
      component="main"
      id="main-content"
      sx={{ textAlign: 'center' }}
      tabIndex={-1}
    >
      <title>{`${t('home.title')} | ${t('common.brandName')}`}</title>
      <h1 data-route-heading="" tabIndex={-1}>
        {t('home.title')}
      </h1>
      <Box
        aria-live="polite"
        component="p"
        sx={{
          fontSize: '1.5em',
          fontWeight: 700,
          my: '0.83em',
          overflowWrap: 'anywhere',
        }}
      >
        {name ? t('home.welcome', { name }) : t('home.intro')}
      </Box>
    </Box>
  );
}
