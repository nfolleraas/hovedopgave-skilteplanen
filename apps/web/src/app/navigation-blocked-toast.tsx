import { Alert, Snackbar, useMediaQuery } from '@mui/material';
import { type ReactElement, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import {
  dismissNavigationNotice,
  getNavigationNotice,
  subscribeToNavigationNotice,
} from './navigation-feedback.js';

/**
 * Announces blocked navigation without moving focus away from the page.
 * @returns A dismissible toast for the current navigation notice.
 */
export function NavigationBlockedToast(): ReactElement {
  const { t } = useTranslation();
  const notice = useSyncExternalStore(
    subscribeToNavigationNotice,
    getNavigationNotice,
  );
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');

  return (
    <Snackbar
      anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      autoHideDuration={8000}
      key={notice}
      onClose={(_, reason) => {
        if (reason !== 'clickaway') dismissNavigationNotice();
      }}
      open={notice !== 0}
      transitionDuration={reduceMotion ? 0 : undefined}
    >
      <Alert
        closeText={t('navigation.dismissBlocked')}
        onClose={dismissNavigationNotice}
        severity="warning"
        variant="filled"
      >
        {t('navigation.blocked')}
      </Alert>
    </Snackbar>
  );
}
