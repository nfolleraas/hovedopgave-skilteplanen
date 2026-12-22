import {
  Alert,
  Box,
  Container,
  Stack,
  Tab,
  Tabs,
  Typography,
} from '@mui/material';
import {
  type ReactElement,
  type SyntheticEvent,
  useEffect,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate } from 'react-router';
import {
  applicantRegistrationPath,
  dashboardPath,
} from '../../app/route-paths.js';
import { useAuth } from '../../hooks/use-auth.js';
import type { AuthSession } from '../../types/auth.types.js';
import {
  clearLoginResult,
  type LoginResult,
  readLoginResult,
  readLoginService,
} from '../../utils/login-result.js';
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
  const { auth, setAuth } = useAuth();
  const [activeTab, setActiveTab] = useState<LoginMethod>('mitid');
  const [result] = useState(readLoginResult);
  const [loginService] = useState(readLoginService);
  const [dismissedNotice, setDismissedNotice] = useState<string | null>(null);

  useEffect(() => {
    clearLoginResult();
  }, []);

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
        : dashboardPath(session);
    return <Navigate replace to={destination} />;
  }

  const noticeType =
    auth.status === 'unavailable'
      ? 'session-unavailable'
      : auth.status === 'expired' ||
          (result === 'authenticated' && auth.status === 'signed-out')
        ? 'expired'
        : result;
  const noticeMessages: Partial<Record<LoginResult | 'expired', string>> = {
    'session-unavailable': t('login.sessionUnavailable'),
    expired: t('login.expired'),
    cancelled: t('login.cancelled'),
    'provider-unavailable': t('login.providerUnavailable', {
      service: loginService ?? t('login.authenticationService'),
    }),
    forbidden: t('login.forbidden'),
    failed: t('login.failed'),
  };
  const noticeMessage = noticeType ? noticeMessages[noticeType] : undefined;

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
          {noticeMessage && noticeType !== dismissedNotice && (
            <Alert
              closeText={t('login.closeAlert')}
              onClose={() => setDismissedNotice(noticeType)}
              role={noticeType === 'cancelled' ? 'status' : 'alert'}
              severity={noticeType === 'cancelled' ? 'info' : 'error'}
            >
              {noticeMessage}
            </Alert>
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
