import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import {
  Alert,
  Box,
  Button,
  Divider,
  Link,
  Paper,
  Typography,
} from '@mui/material';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { generatePath, Link as RouterLink, useParams } from 'react-router';
import { routePaths } from '../../app/route-paths.js';
import { Status } from '../../constants/domain-enums.js';
import { ApplicationDecisionPanel } from './components/application-decision-panel.js';
import { ApplicationReviewSummary } from './components/application-review-summary.js';
import { useApplicationDetails } from './use-application-details.js';

/**
 * Moves focus to the heading when the application has loaded, so keyboard
 * and screen reader users start at the new page content.
 * @param heading - The heading to focus when mounted
 * @returns Nothing
 */
function focusHeading(heading: HTMLHeadingElement | null): void {
  heading?.focus();
}

/**
 * Shows one submitted application so a caseworker can approve or reject it
 * (UC-008).
 * @returns The application review page
 */
export default function ApplicationReviewPage(): ReactElement {
  const { t } = useTranslation();
  const { caseNumber = '' } = useParams();
  const { state, retry, setApplicationStatus } =
    useApplicationDetails(caseNumber);
  const pageTitle =
    state.status === 'loaded'
      ? state.application.title.trim() || t('applicationReview.list.untitled')
      : t('applicationReview.details.title');

  return (
    <Box
      component="main"
      id="main-content"
      sx={{
        width: '100%',
        maxWidth: 1000,
        mx: 'auto',
        px: 2,
        py: { xs: 4, sm: 6 },
        display: 'flex',
        flexDirection: 'column',
        gap: 3,
      }}
      tabIndex={-1}
    >
      <title>{`${pageTitle} | ${t('common.brandName')}`}</title>
      <Link
        component={RouterLink}
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 1,
          minHeight: 44,
          width: 'fit-content',
        }}
        to={routePaths.applicationOverview}
      >
        <ArrowBackIcon aria-hidden="true" fontSize="small" />
        {t('applicationReview.details.back')}
      </Link>
      <Typography
        component="h1"
        key={state.status}
        ref={state.status === 'loaded' ? focusHeading : undefined}
        sx={{ overflowWrap: 'anywhere' }}
        tabIndex={-1}
        variant="h4"
      >
        {pageTitle}
      </Typography>
      {state.status === 'loading' && (
        <Typography color="text.secondary" role="status">
          {t('applicationReview.details.loading')}
        </Typography>
      )}
      {state.status === 'notFound' && (
        <Alert role="alert" severity="error">
          {t('applicationReview.details.notFound')}
        </Alert>
      )}
      {state.status === 'error' && (
        <Alert
          action={
            <Button color="inherit" onClick={retry} size="small">
              {t('applicationReview.retry')}
            </Button>
          }
          role="alert"
          severity="error"
        >
          {t('applicationReview.details.loadError')}
        </Alert>
      )}
      {state.status === 'loaded' && (
        <Paper
          elevation={0}
          sx={{
            border: 1,
            borderColor: 'divider',
            borderRadius: 2,
            p: { xs: 2, sm: 3 },
            display: 'flex',
            flexDirection: 'column',
            gap: 3,
          }}
        >
          <Typography component="h2" variant="h5">
            {t('applicationReview.details.heading')}
          </Typography>
          <ApplicationReviewSummary application={state.application} />
          <Button
            component={RouterLink}
            sx={{ alignSelf: 'flex-start', minHeight: 44 }}
            to={generatePath(routePaths.reviewApplicationFeedback, {
              caseNumber: state.application.caseNumber,
            })}
            variant="outlined"
          >
            {state.application.status === Status.InProgress
              ? t('applicationReview.details.giveFeedback')
              : t('applicationReview.details.viewFeedback')}
          </Button>
          <Divider />
          <ApplicationDecisionPanel
            caseNumber={state.application.caseNumber}
            onDecided={setApplicationStatus}
            status={state.application.status}
            title={pageTitle}
          />
        </Paper>
      )}
    </Box>
  );
}
