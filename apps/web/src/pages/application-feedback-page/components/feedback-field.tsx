import AddCommentOutlinedIcon from '@mui/icons-material/AddCommentOutlined';
import { Box, Button } from '@mui/material';
import { type ReactElement, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { visuallyHidden } from '../../../components/ui/visuallyHidden.js';
import { usePendingFocus } from '../../../hooks/use-pending-focus.js';
import type { FeedbackTarget } from '../../../types/application-feedback.types.js';
import { getFieldLabel, getStepLabels } from '../feedback-labels.js';
import type { FeedbackEditor } from '../use-application-feedback.js';
import { FeedbackComment } from './feedback-comment.js';
import { FeedbackForm } from './feedback-form.js';

interface FeedbackFieldProps {
  feedback: FeedbackEditor;
  target: FeedbackTarget;
}

/**
 * Shows the comments on one part of the application and lets the caseworker
 * add another.
 * @param props - The feedback state and the part being commented on
 * @returns The comments with a button that opens the form, or nothing when
 * there are no comments and none can be added
 */
export function FeedbackField({
  feedback,
  target,
}: FeedbackFieldProps): ReactElement | null {
  const { t } = useTranslation();
  const id = useId();
  const [status, setStatus] = useState('');
  const requestFocus = usePendingFocus(false);
  const key = `${target.category}:${target.itemId ?? ''}`;
  const draft = feedback.drafts[key];
  const subject =
    getFieldLabel(t, feedback.application, target) ??
    getStepLabels(t)[target.category];
  const label = t('applicationFeedback.giveFor', { subject });
  const buttonId = `${id}-button`;
  const messageId = `${id}-message`;
  const comments = feedback.items.filter(
    (item) =>
      item.category === target.category && item.itemId === target.itemId,
  );

  /**
   * Opens the form and moves focus to the message.
   * @returns Nothing
   */
  function openForm(): void {
    setStatus('');
    feedback.changeDraft(key, { category: target.category, message: '' });
    requestFocus(messageId);
  }

  if (!feedback.canGiveFeedback && comments.length === 0) return null;

  // Without a form, nothing in the box takes focus, so the box itself does,
  // which lets keyboard users scroll long comments.
  const isReadOnly = !feedback.canGiveFeedback;

  return (
    <Box
      aria-label={
        isReadOnly
          ? t('applicationFeedback.commentsOn', { subject })
          : undefined
      }
      role={isReadOnly ? 'region' : undefined}
      sx={{
        bgcolor: 'background.supporting',
        border: 1,
        borderColor: 'primary.main',
        borderRadius: 2,
        display: 'flex',
        flexDirection: 'column',
        gap: 2,
        maxHeight: 250,
        overflowY: 'auto',
        p: 2,
      }}
      tabIndex={isReadOnly ? 0 : undefined}
    >
      {comments.map((comment) => (
        <FeedbackComment comment={comment} key={comment.id} />
      ))}
      {feedback.canGiveFeedback && draft && (
        <FeedbackForm
          categoryId={`${id}-category`}
          draft={draft}
          label={label}
          messageId={messageId}
          onCancel={() => {
            feedback.discardDraft(key);
            requestFocus(buttonId);
          }}
          onChange={(changed) => feedback.changeDraft(key, changed)}
          onPost={(_category, message) => {
            feedback.post(key, target, message);
            setStatus(t('applicationFeedback.posted', { subject }));
            requestFocus(buttonId);
          }}
        />
      )}
      {feedback.canGiveFeedback && !draft && (
        <Button
          aria-label={label}
          id={buttonId}
          onClick={openForm}
          startIcon={<AddCommentOutlinedIcon />}
          sx={{ alignSelf: 'flex-start', minHeight: 44 }}
        >
          {t('applicationFeedback.give')}
        </Button>
      )}
      <Box role="status" sx={visuallyHidden}>
        {status}
      </Box>
    </Box>
  );
}
