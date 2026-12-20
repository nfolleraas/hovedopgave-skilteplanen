import { Alert, Box, Link, Typography } from '@mui/material';
import { type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { generatePath, Link as RouterLink, useLocation } from 'react-router';
import { getSubmittedApplications } from '../../api/feedback.api.js';
import { routes } from '../../app/router.js';
import { useLoad } from '../../hooks/use-load.js';
import type { SentFeedbackState } from '../../types/application-feedback.types.js';
import { formatReadableDate } from '../../utils/format-date.js';
import { LoadMessage } from '../application-feedback-page/components/load-message.js';
import { getStatusLabels } from '../application-feedback-page/feedback-labels.js';
import { PermitTable } from '../application-page/create-road-permit/PermitTable.js';

/**
 * Reads the title of the application whose feedback was just sent.
 * @param state - The router state, which can come from any navigation
 * @returns The title, or undefined when the page was not opened after a send
 */
function getSentFeedbackTitle(state: unknown): string | undefined {
  const title = (state as Partial<SentFeedbackState> | null)?.sentFeedbackTitle;
  return typeof title === 'string' ? title : undefined;
}

/**
 * Lists the submitted applications a caseworker can give feedback on.
 * @returns The application overview
 */
export default function ApplicationsPage(): ReactElement {
  const { t, i18n } = useTranslation();
  const statusLabels = getStatusLabels(t);
  const title = t('applications.title');
  const { state, retry } = useLoad(getSubmittedApplications);
  const sentFeedbackTitle = getSentFeedbackTitle(useLocation().state);
  const [confirmationClosed, setConfirmationClosed] = useState(false);

  return (
    <Box
      component="main"
      id="main-content"
      sx={{
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        gap: 3,
        maxWidth: 1200,
        minHeight: '80svh',
        mx: 'auto',
        px: 2,
        py: { xs: 4, sm: 6 },
        width: '100%',
      }}
      tabIndex={-1}
    >
      <title>{`${title} | ${t('common.brandName')}`}</title>
      <Typography
        component="h1"
        data-route-heading=""
        tabIndex={-1}
        variant="h4"
      >
        {title}
      </Typography>
      <Box role="status">
        {sentFeedbackTitle !== undefined && !confirmationClosed && (
          <Alert onClose={() => setConfirmationClosed(true)} severity="success">
            {t('applications.feedbackSent', { title: sentFeedbackTitle })}
          </Alert>
        )}
      </Box>
      <Typography>{t('applications.description')}</Typography>
      {state.status !== 'ready' && (
        <LoadMessage
          errorMessage={t('applications.loadFailed')}
          isLoading={state.status === 'loading'}
          onRetry={retry}
        />
      )}
      {state.status === 'ready' && state.data.length === 0 && (
        <Typography>{t('applications.empty')}</Typography>
      )}
      {state.status === 'ready' && state.data.length > 0 && (
        <PermitTable
          columns={[
            { label: t('permit.municipality.title') },
            { label: t('applications.caseNumber') },
            { label: t('permit.usage.startDate') },
            { label: t('applications.type') },
            { label: t('applications.statusLabel') },
          ]}
          label={title}
          outlined
          rows={state.data.map((application) => ({
            id: application.caseNumber,
            cells: [
              <Link
                component={RouterLink}
                key="title"
                sx={{
                  alignItems: 'center',
                  display: 'inline-flex',
                  fontWeight: 600,
                  minHeight: 44,
                }}
                to={generatePath(routes.applicationFeedback, {
                  caseNumber: application.caseNumber,
                })}
              >
                {application.title}
              </Link>,
              application.caseNumber,
              application.startDate &&
                formatReadableDate(
                  application.startDate,
                  i18n.resolvedLanguage,
                ),
              // An event is a road use permit with events as its usage.
              application.type === 'ExcavationPermit'
                ? t('areas.labels.applicationType.ExcavationPermit')
                : t('areas.labels.applicationType.RoadUsePermit'),
              statusLabels[application.status],
            ],
          }))}
        />
      )}
    </Box>
  );
}
