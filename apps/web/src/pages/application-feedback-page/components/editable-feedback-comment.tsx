import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { Box, Button } from '@mui/material';
import { type ReactElement, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DeleteConfirmationDialog } from '../../../components/ui/dialogs/delete-confirmation-dialog.js';
import { visuallyHidden } from '../../../components/ui/visuallyHidden.js';
import { usePendingFocus } from '../../../hooks/use-pending-focus.js';
import type { Feedback } from '../../../types/application-feedback.types.js';
import type { FeedbackEditor } from '../use-application-feedback.js';
import { FeedbackComment } from './feedback-comment.js';
import { FeedbackForm } from './feedback-form.js';

interface EditableFeedbackCommentProps {
  feedback: FeedbackEditor;
  comment: Feedback;
  /** Moves focus and announces the deletion, because this comment is gone. */
  onDeleted: () => void;
}

/**
 * Shows a comment. A comment that is not sent yet can be edited or deleted,
 * so the caseworker can correct a typo before sending.
 * @param props - The feedback state, the comment, and the deletion handler
 * @returns The comment, its actions, or the form that edits it
 */
export function EditableFeedbackComment({
  feedback,
  comment,
  onDeleted,
}: EditableFeedbackCommentProps): ReactElement {
  const { t } = useTranslation();
  const id = useId();
  const [status, setStatus] = useState('');
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const requestFocus = usePendingFocus(isDeleteOpen);
  const key = `edit:${comment.id}`;
  const draft = feedback.drafts[key];
  const editButtonId = `${id}-edit`;
  const messageId = `${id}-message`;
  const canChange = feedback.canGiveFeedback && feedback.isUnsent(comment.id);

  if (canChange && draft) {
    return (
      <FeedbackForm
        categoryId={`${id}-category`}
        draft={draft}
        label={t('applicationFeedback.editLabel')}
        messageId={messageId}
        onCancel={() => {
          feedback.discardDraft(key);
          requestFocus(editButtonId);
        }}
        onChange={(changed) => feedback.changeDraft(key, changed)}
        onPost={(_category, message) => {
          feedback.edit(key, comment.id, message);
          setStatus(t('applicationFeedback.updated'));
          requestFocus(editButtonId);
        }}
        submitLabel={t('applicationFeedback.save')}
      />
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <FeedbackComment comment={comment} />
      {canChange && (
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 1,
            '& .MuiButton-root': { minHeight: 44 },
          }}
        >
          <Button
            id={editButtonId}
            onClick={() => {
              setStatus('');
              feedback.changeDraft(key, {
                category: comment.category,
                message: comment.message,
              });
              requestFocus(messageId);
            }}
            startIcon={<EditOutlinedIcon />}
          >
            {t('applicationFeedback.edit')}
          </Button>
          <Button
            color="error"
            onClick={() => setIsDeleteOpen(true)}
            startIcon={<DeleteOutlinedIcon />}
          >
            {t('applicationFeedback.delete')}
          </Button>
        </Box>
      )}
      <Box role="status" sx={visuallyHidden}>
        {status}
      </Box>
      <DeleteConfirmationDialog
        description={t('applicationFeedback.deleteDescription')}
        name={comment.message}
        onClose={() => {
          setIsDeleteOpen(false);
          requestFocus(editButtonId);
        }}
        onConfirm={() => {
          setIsDeleteOpen(false);
          feedback.remove(comment.id);
          onDeleted();
        }}
        open={isDeleteOpen}
      />
    </Box>
  );
}
