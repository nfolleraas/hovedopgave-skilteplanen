import { Container, Typography } from '@mui/material';
import { type ReactElement, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { matchPath, Outlet, useLocation, useRevalidator } from 'react-router';
import Footer from '../components/layout/footer/footer.js';
import Navbar from '../components/layout/navbar/navbar.js';
import { routes } from './router.js';

/** Renders the translated fallback for routes that do not match a page. */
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

/** Renders the shared layout and focuses content after supported route changes. */
export default function App(): ReactElement {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const isLoginPage = Boolean(matchPath(routes.login, pathname));
  const { revalidate } = useRevalidator();
  const previousPath = useRef(pathname);
  const hasSkipTarget =
    pathname === routes.home ||
    pathname === routes.application ||
    pathname === routes.login ||
    pathname === routes.createRoadPermit;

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
      {!isLoginPage && <Navbar />}
      <Outlet />
      <Footer />
    </>
  );
}
