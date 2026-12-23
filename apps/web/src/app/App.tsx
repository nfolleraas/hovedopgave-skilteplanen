import { Button, Container, Typography } from '@mui/material';
import { type ReactElement, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  createPath,
  matchPath,
  Outlet,
  useLocation,
  useRevalidator,
  useRouteError,
} from 'react-router';
import Footer from '../components/layout/footer/footer.js';
import Navbar from '../components/layout/navbar/navbar.js';
import { reportError } from '../lib/report-error.js';
import { NavigationBlockedToast } from './navigation-blocked-toast.js';
import { rememberCurrentPage } from './navigation-feedback.js';
import { routePaths } from './route-paths.js';

const skipTargetPaths = new Set<string>([
  routePaths.home,
  routePaths.application,
  routePaths.login,
  routePaths.profile,
  routePaths.createRoadPermit,
  routePaths.adminDashboard,
  routePaths.adminMunicipalities,
  routePaths.adminAdministrators,
  routePaths.adminCaseworkers,
  routePaths.createAdministrator,
  routePaths.createMunicipality,
]);

/**
 * Renders the translated fallback for routes that do not match a page.
 * @returns The not-found page.
 */
export function NotFoundPage(): ReactElement {
  const { t } = useTranslation();

  return (
    <main id="main-content" tabIndex={-1}>
      <Container sx={{ py: 8 }}>
        <Typography component="h1" variant="h4">
          {t('notFound.title')}
        </Typography>
      </Container>
    </main>
  );
}

/**
 * Reports routing errors and displays a translated fallback.
 * @returns The route error page.
 */
export function RouteErrorPage(): ReactElement {
  const { t } = useTranslation();
  const error = useRouteError();

  useEffect(() => {
    reportError('Rendering the page failed', error);
  }, [error]);

  return (
    <main id="main-content" tabIndex={-1}>
      <Container sx={{ py: 8 }}>
        <Typography component="h1" variant="h4">
          {t('routeError.title')}
        </Typography>
        <Typography sx={{ mt: 2 }}>{t('routeError.description')}</Typography>
        <Button href="/" sx={{ mt: 3 }} variant="contained">
          {t('routeError.home')}
        </Button>
      </Container>
    </main>
  );
}

/**
 * Renders the shared layout and focuses content after supported route changes.
 * @returns The application navigation, active route, and footer
 */
export default function App(): ReactElement {
  const { t } = useTranslation();
  const location = useLocation();
  const { pathname } = location;
  const isLoginPage = Boolean(matchPath(routePaths.login, pathname));
  const { revalidate } = useRevalidator();
  const isCreateApplicantPage =
    pathname === routePaths.createPrivateApplicant ||
    pathname === routePaths.createBusinessApplicant;
  const previousPath = useRef(pathname);
  const isCaseWorkerPage =
    matchPath(routePaths.dashboard, pathname) !== null ||
    matchPath(routePaths.caseworkerMunicipality, pathname) !== null ||
    matchPath(routePaths.caseWorkerList, pathname) !== null ||
    matchPath(routePaths.updateMunicipality, pathname) !== null;
  const hasSkipTarget =
    isCaseWorkerPage ||
    skipTargetPaths.has(pathname) ||
    matchPath(routePaths.reviewApplicationFeedback, pathname) !== null ||
    isCreateApplicantPage;

  useEffect(() => {
    rememberCurrentPage(createPath(location));
  }, [location]);

  useEffect(() => {
    if (previousPath.current !== pathname && hasSkipTarget) {
      const main = document.getElementById('main-content');
      (
        main?.querySelector<HTMLElement>('[data-route-heading]') ?? main
      )?.focus();
    }
    previousPath.current = pathname;
  }, [hasSkipTarget, pathname]);

  useEffect(() => {
    if (isLoginPage) return;

    /**
     * Rechecks the protected route session when the platform regains focus.
     * @returns Nothing.
     */
    function checkSessionOnFocus(): void {
      void revalidate();
    }

    window.addEventListener('focus', checkSessionOnFocus);
    return () => {
      window.removeEventListener('focus', checkSessionOnFocus);
    };
  }, [isLoginPage, revalidate]);

  return (
    <>
      {hasSkipTarget && (
        <a className="skip-link" href="#main-content">
          {t('navigation.skipToMain')}
        </a>
      )}
      <Navbar />
      <Outlet />
      <NavigationBlockedToast />
      {!isCreateApplicantPage && <Footer />}
    </>
  );
}
