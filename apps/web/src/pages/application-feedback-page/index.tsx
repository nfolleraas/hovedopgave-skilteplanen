import { Box, Button, Chip, Typography } from '@mui/material';
import { type ReactElement, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { generatePath, Link, useParams } from 'react-router';
import { getApiErrorStatus } from '../../api/client.api.js';
import { getApplicationFeedback } from '../../api/feedback.api.js';
import { routePaths } from '../../app/route-paths.js';
import {
  type DetailItem,
  MasterDetailGrid,
} from '../../components/layout/masterDetail/masterDetail.js';
import { SummarySection } from '../../components/ui/summary/summary-parts.js';
import { useLoad } from '../../hooks/use-load.js';
import type { ApplicationFeedback } from '../../types/application-feedback.types.js';
import {
  ActorsSection,
  DocumentsSection,
  MaterialsSection,
  RoadMarkingSection,
  TitleSection,
  UsageSection,
} from './components/application-sections.js';
import { FeedbackStep } from './components/feedback-step.js';
import { LoadMessage } from './components/load-message.js';
import { getStatusLabels, getStepLabels } from './feedback-labels.js';
import { useApplicationFeedback } from './use-application-feedback.js';

/**
 * Shows the application's steps with feedback, followed by a feedback
 * overview and a summary.
 * @param props - The application and the feedback already sent
 * @returns The caseworker's view of the application
 */
function ApplicationReview({
  loaded,
}: {
  loaded: ApplicationFeedback;
}): ReactElement {
  const { t } = useTranslation();
  const feedback = useApplicationFeedback(loaded);
  const { application } = feedback;
  const stepLabels = getStepLabels(t);

  const sections = [
    {
      id: 'title',
      label: stepLabels.title,
      Section: TitleSection,
    },
    { id: 'usage', label: stepLabels.areas, Section: UsageSection },
    {
      id: 'materials',
      label: stepLabels.materials,
      Section: MaterialsSection,
    },
    { id: 'actors', label: stepLabels.actors, Section: ActorsSection },
    {
      id: 'road-marking',
      label: stepLabels.roadMarking,
      Section: RoadMarkingSection,
    },
    {
      id: 'documents',
      label: stepLabels.documents,
      Section: DocumentsSection,
    },
  ];
  const steps: DetailItem[] = [
    ...sections.map(({ id, label, Section }) => ({
      id,
      label,
      content: <Section application={application} feedback={feedback} />,
    })),
    {
      id: 'feedback',
      label: t('applicationFeedback.step'),
      content: <FeedbackStep feedback={feedback} />,
    },
    {
      id: 'summary',
      label: t('applicationFeedback.summary'),
      content: (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {sections.map(({ id, label, Section }) => (
            <SummarySection key={id} title={label}>
              <Section application={application} headingLevel="h4" />
            </SummarySection>
          ))}
        </Box>
      ),
    },
  ];

  return (
    <>
      <Box
        sx={{
          alignItems: 'center',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 2,
          mb: 3,
        }}
      >
        <Typography
          component="h1"
          data-route-heading=""
          sx={{ overflowWrap: 'anywhere' }}
          tabIndex={-1}
          variant="h5"
        >
          {application.title}
        </Typography>
        <Chip
          label={`${t('applications.statusLabel')}: ${getStatusLabels(t)[application.status]}`}
          variant="outlined"
        />
      </Box>
      <MasterDetailGrid hideSubmit items={steps} reserveSideColumn />
    </>
  );
}

/**
 * Loads one application and shows it for review.
 * @param props - The case number of the application
 * @returns The review, or a message while loading or after an error
 */
function ApplicationLoader({
  caseNumber,
}: {
  caseNumber: string;
}): ReactElement {
  const { t } = useTranslation();
  const load = useCallback(
    () => getApplicationFeedback(caseNumber),
    [caseNumber],
  );
  const { state, retry } = useLoad(load);

  if (state.status === 'ready') {
    return <ApplicationReview loaded={state.data} />;
  }

  const isMissing =
    state.status === 'error' && getApiErrorStatus(state.error) === 404;
  return (
    <>
      <Typography component="h1" sx={{ mb: 2 }} variant="h5">
        {t('applicationFeedback.title')}
      </Typography>
      <LoadMessage
        errorMessage={
          isMissing
            ? t('applicationFeedback.notFound')
            : t('applicationFeedback.loadFailed')
        }
        isLoading={state.status === 'loading'}
        onRetry={isMissing ? undefined : retry}
      />
    </>
  );
}

/**
 * Lets a caseworker read a submitted application and comment on its parts.
 * @returns The feedback page for the case number in the URL
 */
export default function ApplicationFeedbackPage(): ReactElement {
  const { t } = useTranslation();
  const { caseNumber } = useParams();
  if (!caseNumber) throw new Error('The route must have a case number.');

  return (
    <Box
      component="main"
      id="main-content"
      sx={{
        boxSizing: 'border-box',
        minHeight: '80svh',
        px: { xs: 2, md: 4 },
        py: 4,
      }}
      tabIndex={-1}
    >
      <title>{`${t('applicationFeedback.title')} | ${t('common.brandName')}`}</title>
      <Button
        component={Link}
        sx={{ mb: 2, minHeight: 44 }}
        to={generatePath(routePaths.reviewApplication, { caseNumber })}
      >
        {t('applicationFeedback.backToApplication')}
      </Button>
      <ApplicationLoader caseNumber={caseNumber} key={caseNumber} />
    </Box>
  );
}
