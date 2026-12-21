import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
} from '@mui/material';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import {
  type CaseNotification,
  eventLabel,
} from '../../api/notifications.api.js';

/**
 * Displays the selected notification and links to its application.
 * @param props - The current selection, read error state and close handler
 * @returns The notification dialog
 */
export default function NotificationDialog({
  selected,
  saveFailed,
  close,
}: {
  selected: CaseNotification | undefined;
  saveFailed: boolean;
  close: () => void;
}): ReactElement {
  const { t } = useTranslation('translation', {
    keyPrefix: 'caseworker.dashboard',
  });
  return (
    <Dialog
      aria-labelledby="notification-case"
      fullWidth
      onClose={close}
      open={Boolean(selected)}
      sx={{ overflowWrap: 'anywhere' }}
    >
      {selected && (
        <>
          <DialogTitle id="notification-case">
            {t('case', { number: selected.application.caseNumber })}
          </DialogTitle>
          <DialogContent>
            <Typography sx={{ fontWeight: 600 }}>
              {selected.application.title}
            </Typography>
            {selected.feedback ? (
              <Typography sx={{ whiteSpace: 'pre-wrap' }}>
                {selected.message === 'Feedback' && (
                  <strong>{selected.feedback.category}: </strong>
                )}
                {selected.feedback.message}
              </Typography>
            ) : (
              <>
                {selected.application.applicantReference.trim() && (
                  <Typography>
                    {t('reference')}: {selected.application.applicantReference}
                  </Typography>
                )}
                <Typography>
                  {selected.message
                    ? t(eventLabel(selected.message))
                    : `${t('status')}: ${t(selected.application.status)}`}
                </Typography>
              </>
            )}
            {selected.rejectionReason && (
              <Typography sx={{ whiteSpace: 'pre-wrap' }}>
                {t('reason')}: {selected.rejectionReason}
              </Typography>
            )}
            {saveFailed && <Alert severity="error">{t('saveError')}</Alert>}
          </DialogContent>
          <DialogActions>
            <Button
              component={Link}
              onClick={close}
              sx={{ minHeight: 44 }}
              to={{
                search: new URLSearchParams({
                  sag: selected.application.caseNumber,
                }).toString(),
              }}
              variant="contained"
            >
              {t('goToApplication')}
            </Button>
            <Button onClick={close}>{t('close')}</Button>
          </DialogActions>
        </>
      )}
    </Dialog>
  );
}
