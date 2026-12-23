import { Box } from '@mui/material';
import { type ReactElement, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLoaderData, useSearchParams } from 'react-router';
import { getCurrentUserName } from '../../api/current-user.api.js';
import { reportError } from '../../lib/report-error.js';
import type { AuthSession } from '../../types/auth.types.js';
import { Notifications } from '../dashboard-page/notifications.js';

/**
 * Welcomes the signed-in user without blocking the page on profile loading.
 * @returns The translated home page with a focusable heading.
 */
export default function HomePage(): ReactElement {
  const { t } = useTranslation();
  const session = useLoaderData<AuthSession>();
  const [params] = useSearchParams();
  const applicant =
    session.actor === 'APPLICANT' && session.tokenUse === 'ACCESS';
  const number = applicant ? params.get('sag') : null;
  const title =
    number !== null ? t('caseworker.dashboard.application') : t('home.title');
  const previous = useRef(number);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (previous.current !== number) heading.current?.focus();
    previous.current = number;
  }, [number]);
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

    /**
     * Refreshes the greeting while the current session is active.
     * @returns A promise resolving after the profile request finishes.
     */
    async function refreshGreeting(): Promise<void> {
      try {
        const name = await getCurrentUserName(session, controller.signal);
        if (!controller.signal.aborted) setGreeting({ session, name });
      } catch (error: unknown) {
        if (controller.signal.aborted) return;
        reportError('Home page greeting refresh failed', error);
      }
    }

    void refreshGreeting();
    return () => controller.abort();
  }, [session]);

  return (
    <Box
      component="main"
      id="main-content"
      sx={{
        maxWidth: 850,
        mx: 'auto',
        p: { xs: 2, sm: 4 },
        overflowWrap: 'anywhere',
      }}
      tabIndex={-1}
    >
      <title>{`${title} | ${t('common.brandName')}`}</title>
      <h1 data-route-heading="" ref={heading} tabIndex={-1}>
        {title}
      </h1>
      {number === null && (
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
      )}
      {applicant && <Notifications municipalityId={null} />}
    </Box>
  );
}
