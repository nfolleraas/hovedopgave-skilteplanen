import { Alert, Box, Button, Link, Typography } from '@mui/material';
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { generatePath, Link as RouterLink, useLocation } from 'react-router';
import { getSubmittedApplications } from '../../api/applications.api.js';
import { routePaths } from '../../app/route-paths.js';
import type { SentFeedbackState } from '../../types/application-feedback.types.js';
import type { SubmittedApplication } from '../../types/application-review.types.js';
import { PermitTable } from '../application-page/create-road-permit/PermitTable.js';
import {
  type ApplicationFilters,
  defaultApplicationFilters,
  filterApplications,
} from './application-filters.js';
import {
  formatReviewDate,
  getApplicationTypeLabels,
  getStatusLabels,
} from './application-review-labels.js';
import { ApplicationFilterPanel } from './components/application-filter-panel.js';

/**
 * Reads the title of the application whose feedback was just sent.
 * @param state - The router state, which can come from any navigation
 * @returns The title, or undefined when the page was not opened after a send
 */
function getSentFeedbackTitle(state: unknown): string | undefined {
  const title = (state as Partial<SentFeedbackState> | null)?.sentFeedbackTitle;
  return typeof title === 'string' ? title : undefined;
}

type ListState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'loaded'; applications: SubmittedApplication[] };

/**
 * Lists the submitted applications a caseworker can review (UC-008 step 1).
 * @returns The caseworker's application overview
 */
export default function ReviewApplicationsPage(): ReactElement {
  const { t, i18n } = useTranslation();
  const [state, setState] = useState<ListState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const statusLabels = getStatusLabels(t);
  const typeLabels = getApplicationTypeLabels(t);
  const title = t('applicationReview.list.title');
  const sentFeedbackTitle = getSentFeedbackTitle(useLocation().state);
  const [confirmationClosed, setConfirmationClosed] = useState(false);
  const [filters, setFilters] = useState<ApplicationFilters>(
    defaultApplicationFilters,
  );
  const shownApplications = useMemo(
    () =>
      state.status === 'loaded'
        ? filterApplications(state.applications, filters)
        : [],
    [state, filters],
  );

  useEffect(() => {
    // Re-run when the user asks to try again.
    void attempt;
    const controller = new AbortController();
    setState({ status: 'loading' });

    /**
     * Loads the applications and stores the result unless the effect ended.
     * @returns A promise that settles when the list is loaded or has failed
     */
    async function load(): Promise<void> {
      try {
        const applications = await getSubmittedApplications(controller.signal);
        setState({ status: 'loaded', applications });
      } catch {
        if (!controller.signal.aborted) setState({ status: 'error' });
      }
    }

    void load();
    return () => controller.abort();
  }, [attempt]);

  /**
   * Loads the list again after a failed request.
   * @returns Nothing
   */
  const retry = useCallback((): void => setAttempt((value) => value + 1), []);

  return (
    <Box
      aria-labelledby="review-applications-title"
      component="main"
      id="main-content"
      sx={{
        width: '100%',
        maxWidth: 1200,
        mx: 'auto',
        px: 2,
        py: { xs: 4, sm: 6 },
        display: 'flex',
        flexDirection: 'column',
        gap: 3,
      }}
      tabIndex={-1}
    >
      <title>{`${title} | ${t('common.brandName')}`}</title>
      <Typography component="h1" id="review-applications-title" variant="h4">
        {title}
      </Typography>
      <Box role="status">
        {sentFeedbackTitle !== undefined && !confirmationClosed && (
          <Alert onClose={() => setConfirmationClosed(true)} severity="success">
            {t('applicationFeedback.sent', { title: sentFeedbackTitle })}
          </Alert>
        )}
      </Box>
      <Typography color="text.secondary">
        {t('applicationReview.list.description')}
      </Typography>
      <Typography
        color="text.secondary"
        role="status"
        sx={{ '&:empty': { display: 'none' } }}
      >
        {state.status === 'loading' && t('applicationReview.list.loading')}
        {state.status === 'loaded' &&
          state.applications.length === 0 &&
          t('applicationReview.list.empty')}
      </Typography>
      {state.status === 'error' && (
        <Alert
          action={
            <Button color="inherit" onClick={retry} size="small">
              {t('applicationReview.retry')}
            </Button>
          }
          severity="error"
        >
          {t('applicationReview.list.loadError')}
        </Alert>
      )}
      {state.status === 'loaded' && state.applications.length > 0 && (
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '240px 1fr' },
            alignItems: 'start',
            gap: 3,
          }}
        >
          <ApplicationFilterPanel filters={filters} onChange={setFilters} />
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Typography color="text.secondary" role="status">
              {t('applicationReview.filters.showing', {
                shown: shownApplications.length,
                total: state.applications.length,
              })}
            </Typography>
            {shownApplications.length === 0 ? (
              <Typography>
                {t('applicationReview.filters.noMatches')}
              </Typography>
            ) : (
              <PermitTable
                columns={[
                  { label: t('applicationReview.list.columns.title') },
                  { label: t('applicationReview.list.columns.startDate') },
                  { label: t('applicationReview.list.columns.status') },
                  { label: t('applicationReview.list.columns.type') },
                ]}
                label={title}
                outlined
                rows={shownApplications.map((application) => ({
                  id: application.caseNumber,
                  cells: [
                    <Link
                      component={RouterLink}
                      key="title"
                      sx={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        minHeight: 44,
                        fontWeight: 600,
                      }}
                      to={generatePath(routePaths.reviewApplication, {
                        caseNumber: application.caseNumber,
                      })}
                    >
                      {application.title.trim() ||
                        t('applicationReview.list.untitled')}
                    </Link>,
                    application.startDate
                      ? formatReviewDate(
                          application.startDate,
                          i18n.resolvedLanguage,
                        )
                      : '—',
                    statusLabels[application.status],
                    typeLabels[application.type],
                  ],
                }))}
              />
            )}
          </Box>
        </Box>
      )}
    </Box>
  );
}
