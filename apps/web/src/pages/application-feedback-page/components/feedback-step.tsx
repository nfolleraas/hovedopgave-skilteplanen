import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Typography,
} from '@mui/material';
import { type ReactElement, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { getApiErrorCode, getApiErrorStatus } from '../../../api/client.api.js';
import { routes } from '../../../app/router.js';
import { usePendingFocus } from '../../../hooks/use-pending-focus.js';
import { reportError } from '../../../lib/report-error.js';
import {
  type Feedback,
  feedbackCategories,
  type SentFeedbackState,
} from '../../../types/application-feedback.types.js';
import { formatReadableDate } from '../../../utils/format-date.js';
import { getFieldLabel, getStepLabels } from '../feedback-labels.js';
import type { FeedbackEditor } from '../use-application-feedback.js';
import { EditableFeedbackComment } from './editable-feedback-comment.js';
import { FeedbackComment } from './feedback-comment.js';
import { FeedbackForm } from './feedback-form.js';
import { SendFeedbackDialog } from './send-feedback-dialog.js';

const draftKey = 'general';

interface FeedbackThreadProps {
  feedback: FeedbackEditor;
  item: Feedback;
  fieldLabel: string;
  onDeleted: () => void;
}

/**
 * Shows one comment as a row with the commented field. The row expands to the
 * full text and the replies, or to the actions of a comment not sent yet.
 * @param props - The feedback state, the comment, the name of its field, and
 * the deletion handler
 * @returns The expandable comment
 */
function FeedbackThread({
  feedback,
  item,
  fieldLabel,
  onDeleted,
}: FeedbackThreadProps): ReactElement {
  const { t, i18n } = useTranslation();
  const id = useId();
  const [expanded, setExpanded] = useState(false);

  return (
    <Accordion
      disableGutters
      expanded={expanded}
      onChange={(_event, isExpanded) => setExpanded(isExpanded)}
      variant="outlined"
    >
      <AccordionSummary
        aria-controls={`${id}-content`}
        expandIcon={<ExpandMoreIcon />}
        id={`${id}-header`}
        sx={{ '& .MuiAccordionSummary-content': { minWidth: 0 } }}
      >
        <Box
          sx={{
            display: 'grid',
            flexGrow: 1,
            columnGap: 2,
            gridTemplateColumns: {
              xs: 'minmax(0, 1fr)',
              sm: 'minmax(0, 1fr) auto',
            },
            minWidth: 0,
            overflowWrap: 'anywhere',
            pr: 1,
          }}
        >
          <Typography component="span" sx={{ fontWeight: 600 }}>
            {fieldLabel}
          </Typography>
          <Typography color="text.secondary" component="span" variant="body2">
            {formatReadableDate(item.createdAt, i18n.resolvedLanguage)}
          </Typography>
          {/* The full comment is shown below the row once it is expanded. */}
          {!expanded && (
            <Typography component="span" noWrap variant="body2">
              {`${item.authorName ?? t('applicationFeedback.unknownAuthor')}: ${item.message}`}
            </Typography>
          )}
          {item.replies.length > 0 && (
            <Typography color="text.secondary" component="span" variant="body2">
              {t('applicationFeedback.replies')}: {item.replies.length}
            </Typography>
          )}
        </Box>
      </AccordionSummary>
      <AccordionDetails
        sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}
      >
        <EditableFeedbackComment
          comment={item}
          feedback={feedback}
          onDeleted={onDeleted}
        />
        {item.replies.length > 0 && (
          <Box
            aria-label={t('applicationFeedback.replies')}
            component="ul"
            sx={{
              borderColor: 'primary.main',
              borderLeft: 2,
              display: 'flex',
              flexDirection: 'column',
              gap: 2,
              listStyle: 'none',
              m: 0,
              ml: { xs: 1, sm: 4 },
              p: 0,
              pl: 2,
            }}
          >
            {item.replies.map((reply) => (
              <li key={reply.id}>
                <FeedbackComment comment={reply} />
              </li>
            ))}
          </Box>
        )}
      </AccordionDetails>
    </Accordion>
  );
}

interface FeedbackGroupProps {
  feedback: FeedbackEditor;
  stepLabel: string;
  items: Feedback[];
  onDeleted: () => void;
}

/**
 * Shows the comments on one step together.
 * @param props - The feedback state, the step's name, its comments, and the
 * deletion handler
 * @returns The step's heading and its comments
 */
function FeedbackGroup({
  feedback,
  stepLabel,
  items,
  onDeleted,
}: FeedbackGroupProps): ReactElement {
  const { t } = useTranslation();
  const headingId = useId();

  return (
    <Box
      aria-labelledby={headingId}
      component="section"
      sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}
    >
      <Typography component="h3" id={headingId} variant="h6">
        {stepLabel} ({items.length})
      </Typography>
      <Box
        aria-labelledby={headingId}
        component="ul"
        sx={{
          display: 'flex',
          flexDirection: 'column',
          gap: 1,
          listStyle: 'none',
          m: 0,
          p: 0,
        }}
      >
        {items.map((item) => (
          <li key={item.id}>
            <FeedbackThread
              feedback={feedback}
              fieldLabel={
                getFieldLabel(t, feedback.application, item) ??
                t('applicationFeedback.wholeStep')
              }
              item={item}
              onDeleted={onDeleted}
            />
          </li>
        ))}
      </Box>
    </Box>
  );
}

/**
 * Collects all feedback on the application, lets the caseworker add more, and
 * sends it all at once, which reopens the application for the applicant.
 * @param props - The feedback state
 * @returns The feedback overview
 */
export function FeedbackStep({
  feedback,
}: {
  feedback: FeedbackEditor;
}): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const id = useId();
  const [status, setStatus] = useState('');
  const [sendError, setSendError] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const requestFocus = usePendingFocus(dialogOpen);
  const { application, items } = feedback;
  const stepLabels = getStepLabels(t);
  const draft = feedback.drafts[draftKey];
  const buttonId = `${id}-create`;
  const categoryId = `${id}-category`;

  /**
   * Sends the feedback and returns to the application overview, which confirms
   * it. The comments are kept when sending fails.
   * @returns A promise that resolves when the result is shown
   */
  async function send(): Promise<void> {
    setDialogOpen(false);
    setStatus('');
    setSendError('');
    try {
      await feedback.send();
      const state: SentFeedbackState = { sentFeedbackTitle: application.title };
      await navigate(routes.applicationOverview, { state });
    } catch (error) {
      reportError('Sending feedback failed.', error);
      setSendError(getSendErrorMessage(error));
    }
  }

  /**
   * Explains why the feedback was not sent.
   * @param error - The error from the request
   * @returns The message shown to the caseworker
   */
  function getSendErrorMessage(error: unknown): string {
    if (getApiErrorCode(error) === 'APPLICATION_NOT_IN_PROGRESS') {
      return t('applicationFeedback.notInProgress');
    }
    // Until login exists, the API answers 503 when no demo caseworker is set.
    if (getApiErrorStatus(error) === 503) {
      return t('applicationFeedback.caseWorkerNotConfigured');
    }
    return t('applicationFeedback.sendFailed');
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Box role="status">
        {status && <Alert severity="success">{status}</Alert>}
      </Box>
      {items.length > 0 ? (
        <Box
          aria-label={t('applicationFeedback.list')}
          component="ul"
          sx={{
            display: 'flex',
            flexDirection: 'column',
            gap: 3,
            listStyle: 'none',
            m: 0,
            p: 0,
          }}
        >
          {feedbackCategories.map((category) => {
            const categoryItems = items.filter(
              (item) => item.category === category,
            );
            if (categoryItems.length === 0) return null;
            return (
              <li key={category}>
                <FeedbackGroup
                  feedback={feedback}
                  items={categoryItems}
                  onDeleted={() => {
                    setStatus(t('applicationFeedback.deleted'));
                    requestFocus(draft ? categoryId : buttonId);
                  }}
                  stepLabel={stepLabels[category]}
                />
              </li>
            );
          })}
        </Box>
      ) : (
        <Typography>{t('applicationFeedback.empty')}</Typography>
      )}
      {feedback.canGiveFeedback && draft && (
        <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 2 }}>
          <FeedbackForm
            categoryId={categoryId}
            draft={draft}
            label={t('applicationFeedback.create')}
            messageId={`${id}-message`}
            onCancel={() => {
              feedback.discardDraft(draftKey);
              requestFocus(buttonId);
            }}
            onChange={(changed) => feedback.changeDraft(draftKey, changed)}
            onPost={(category, message) => {
              feedback.post(draftKey, { category, itemId: null }, message);
              setStatus(
                t('applicationFeedback.posted', {
                  subject: stepLabels[category],
                }),
              );
              requestFocus(buttonId);
            }}
            showCategory
          />
        </Box>
      )}
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 1,
          '& .MuiButton-root': { minHeight: 44 },
        }}
      >
        {feedback.canGiveFeedback && !draft && (
          <Button
            id={buttonId}
            onClick={() => {
              setStatus('');
              feedback.changeDraft(draftKey, { category: '', message: '' });
              requestFocus(categoryId);
            }}
            variant="contained"
          >
            {t('applicationFeedback.create')}
          </Button>
        )}
        {(feedback.canGiveFeedback || feedback.isSending) &&
          feedback.hasUnsent && (
            <Button
              loading={feedback.isSending}
              onClick={() => setDialogOpen(true)}
              variant="outlined"
            >
              {t('applicationFeedback.send')}
            </Button>
          )}
      </Box>
      {sendError && <Alert severity="error">{sendError}</Alert>}
      <SendFeedbackDialog
        hasUnfinished={feedback.hasUnfinished}
        onClose={() => setDialogOpen(false)}
        onConfirm={send}
        open={dialogOpen}
      />
    </Box>
  );
}
