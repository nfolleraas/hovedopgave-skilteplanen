import { Box, Container, Stack, Tab, Tabs, Typography } from '@mui/material';
import {
  type ReactElement,
  type SyntheticEvent,
  useEffect,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useSearchParams } from 'react-router';
import { applicantRegistrationPath, routes } from '../../app/router.js';
import { useAuth } from '../../hooks/use-auth.js';
import type { AuthSession } from '../../types/auth.types.js';
import { AdminLogin } from './components/admin-login.js';
import { MitidLogin } from './components/mitid-login.js';
import { MunicipalityLogin } from './components/municipality-login.js';

type LoginMethod = 'mitid' | 'municipality' | 'admin';

/**
 * Presents the available login methods and the current browser session.
 * @returns The shared login page.
 */
export default function LoginPage(): ReactElement {
  const { t } = useTranslation();
  const [search] = useSearchParams();
  const { auth, setAuth } = useAuth();
  const [activeTab, setActiveTab] = useState<LoginMethod>('mitid');
  const result = search.get('result');

  useEffect(() => {
    const previousTitle = document.title;
    document.title = `${t('login.title')} | Skilteplanen`;
    return () => {
      document.title = previousTitle;
    };
  }, [t]);

  /**
   * Selects the login method associated with the activated tab.
   * @param _event - The interaction that activated the tab.
   * @param method - The selected login method.
   * @returns Nothing.
   */
  function selectTab(_event: SyntheticEvent, method: LoginMethod): void {
    setActiveTab(method);
  }

  /**
   * Displays the verified administrator session after a successful login.
   * @param session - The authenticated administrator session.
   * @returns Nothing.
   */
  function showSession(session: AuthSession): void {
    setAuth({ status: 'signed-in', session });
  }

  if (auth.status === 'signed-in') {
    const { session } = auth;
    const destination =
      session.tokenUse === 'ONBOARDING'
        ? applicantRegistrationPath(session.applicantType)
        : routes.home;
    return <Navigate replace to={destination} />;
  }

  const loginTabs = [
    { method: 'mitid', label: 'MitID', content: <MitidLogin /> },
    {
      method: 'municipality',
      label: t('login.municipality'),
      content: <MunicipalityLogin />,
    },
    {
      method: 'admin',
      label: t('login.administrator'),
      content: <AdminLogin onLogin={showSession} />,
    },
  ] as const;

  return (
    <main id="main-content" tabIndex={-1}>
      <Container maxWidth="sm" sx={{ py: 4 }}>
        <Stack spacing={3}>
          <Typography component="h1" variant="h4">
            {t('login.title')}
          </Typography>
          {auth.status === 'loading' && (
            <Typography role="status">{t('login.checkingSession')}</Typography>
          )}
          {(auth.status === 'unavailable' ||
            result === 'session-unavailable') && (
            <Typography role="alert">
              {t('login.sessionUnavailable')}
            </Typography>
          )}
          {auth.status === 'expired' && (
            <Typography role="alert">{t('login.expired')}</Typography>
          )}
          {result === 'cancelled' && (
            <Typography role="status">{t('login.cancelled')}</Typography>
          )}
          {result === 'provider-unavailable' && (
            <Typography role="alert">
              {t('login.providerUnavailable')}
            </Typography>
          )}
          {result === 'forbidden' && (
            <Typography role="alert">{t('login.forbidden')}</Typography>
          )}
          {result === 'failed' && (
            <Typography role="alert">{t('login.failed')}</Typography>
          )}
          {result === 'authenticated' && auth.status === 'signed-out' && (
            <Typography role="alert">{t('login.expired')}</Typography>
          )}
          {auth.status !== 'loading' && (
            <Box>
              <Tabs
                aria-label={t('login.title')}
                onChange={selectTab}
                sx={{ mb: 2 }}
                value={activeTab}
                variant="fullWidth"
              >
                {loginTabs.map(({ method, label }) => (
                  <Tab
                    aria-controls={`login-panel-${method}`}
                    id={`login-tab-${method}`}
                    key={method}
                    label={label}
                    sx={{ minWidth: 0, px: 0.5, textTransform: 'none' }}
                    value={method}
                  />
                ))}
              </Tabs>
              {loginTabs.map(({ method, content }) => (
                <div
                  aria-labelledby={`login-tab-${method}`}
                  hidden={activeTab !== method}
                  id={`login-panel-${method}`}
                  key={method}
                  role="tabpanel"
                >
                  {content}
                </div>
              ))}
            </Box>
          )}
        </Stack>
      </Container>
    </main>
  );
}
