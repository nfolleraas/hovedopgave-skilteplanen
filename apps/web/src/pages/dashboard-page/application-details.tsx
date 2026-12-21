import { Alert, Button, Paper, Stack, Typography } from '@mui/material';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { CaseNotification } from '../../api/notifications.api.js';
import PermitDetails from './permit-details.js';

/**
 * Shows the requested application and its available applicant messages.
 * @param props - The case number, assigned notifications and loading error state
 * @returns The application details or a loading, error or unavailable state
 */
export default function ApplicationDetails({
  municipalityId,
  caseNumber,
  items,
  failed,
}: {
  municipalityId: number | null;
  caseNumber: string;
  items: CaseNotification[] | undefined;
  failed: boolean;
}): ReactElement {
  const { t } = useTranslation('translation', {
    keyPrefix: 'caseworker.dashboard',
  });
  const matches = items?.filter(
    /**
     * Limits the view to the requested case in the authorized list.
     * @param item - An assigned notification
     * @returns Whether it belongs to this case
     */
    (item) => item.application.caseNumber === caseNumber,
  );
  const current = matches?.[0];
  const application = current?.application;
  const messages: ReactElement[] = [];
  for (const item of matches ?? []) {
    if (item.feedback) {
      messages.push(
        <Typography key={item.uuid} sx={{ whiteSpace: 'pre-wrap' }}>
          {item.message === 'Feedback' && (
            <strong>{item.feedback.category}: </strong>
          )}
          {item.feedback.message}
        </Typography>,
      );
    }
  }
  return (
    <Stack spacing={2} sx={{ overflowWrap: 'anywhere' }}>
      <Button
        component={Link}
        sx={{ alignSelf: 'start', minHeight: 44 }}
        to="."
      >
        {t('back')}
      </Button>
      {failed && <Alert severity="error">{t('error')}</Alert>}
      {!items && !failed && <output>{t('loading')}</output>}
      {items && !application && (
        <Alert severity="warning">{t('unavailable')}</Alert>
      )}
      {current && application && (
        <Stack component={Paper} spacing={2} sx={{ p: 3, borderRadius: 2 }}>
          <Typography component="h2" variant="h5">
            {application.title}
          </Typography>
          {application.applicantReference && (
            <Typography>
              {t('reference')}: {application.applicantReference}
            </Typography>
          )}
          <Typography>
            {t('status')}: {t(application.status)}
          </Typography>
          <PermitDetails
            key={current.uuid}
            municipalityId={municipalityId}
            notification={current}
          />
          {messages.length > 0 && (
            <Typography component="h3" variant="h6">
              {t(municipalityId === null ? 'workerMessages' : 'messages')}
            </Typography>
          )}
          {messages}
        </Stack>
      )}
    </Stack>
  );
}
