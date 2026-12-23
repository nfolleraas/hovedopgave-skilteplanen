import { Box, Button, MenuItem, TextField } from '@mui/material';
import { type ReactElement, type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  type FeedbackCategory,
  feedbackCategories,
} from '../../../types/application-feedback.types.js';
import { focusById } from '../../../utils/focus-by-id.js';
import { getStepLabels } from '../feedback-labels.js';
import type { FeedbackDraft } from '../use-application-feedback.js';

// The same limit as in
// apps/api/src/modules/feedback/dto/feedback-comment.dto.ts.
const maxMessageLength = 3000;

interface FeedbackFormProps {
  /** Names the form for screen readers. */
  label: string;
  categoryId: string;
  messageId: string;
  draft: FeedbackDraft;
  /** Lets the caseworker choose the category. */
  showCategory?: boolean;
  /** The submit button's text, which is "Add" unless another is given. */
  submitLabel?: string;
  onChange: (draft: FeedbackDraft) => void;
  onCancel: () => void;
  onPost: (category: FeedbackCategory, message: string) => void;
}

/**
 * Form for writing a comment, optionally with a category. Shows errors next
 * to the fields and focuses the first one when the form is incomplete.
 * @param props - The draft values, field ids, and event handlers
 * @returns The feedback form
 */
export function FeedbackForm({
  label,
  categoryId,
  messageId,
  draft,
  showCategory = false,
  submitLabel,
  onChange,
  onCancel,
  onPost,
}: FeedbackFormProps): ReactElement {
  const { t } = useTranslation();
  const [showErrors, setShowErrors] = useState(false);
  const stepLabels = getStepLabels(t);
  const message = draft.message.trim();
  const categoryError = showErrors && !draft.category;
  const messageError = showErrors && !message;

  /**
   * Posts a complete comment or points to the first missing field.
   * @param event - The form's submit event
   * @returns Nothing
   */
  function handleSubmit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (draft.category && message) {
      onPost(draft.category, message);
      return;
    }
    setShowErrors(true);
    focusById(draft.category ? messageId : categoryId);
  }

  return (
    <Box
      aria-label={label}
      component="form"
      noValidate
      onSubmit={handleSubmit}
      sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}
    >
      {showCategory && (
        <TextField
          error={categoryError}
          fullWidth
          helperText={
            categoryError && t('applicationFeedback.categoryRequired')
          }
          id={categoryId}
          label={t('applicationFeedback.category')}
          onChange={(event) =>
            onChange({
              ...draft,
              category: event.target.value as FeedbackCategory,
            })
          }
          required
          select
          value={draft.category}
        >
          {feedbackCategories.map((category) => (
            <MenuItem key={category} value={category}>
              {stepLabels[category]}
            </MenuItem>
          ))}
        </TextField>
      )}
      <TextField
        error={messageError}
        fullWidth
        helperText={
          messageError
            ? t('applicationFeedback.messageRequired')
            : t('applicationFeedback.characterCount', {
                length: draft.message.length,
                max: maxMessageLength,
              })
        }
        id={messageId}
        label={t('applicationFeedback.message')}
        // The field grows to ten lines and then scrolls.
        maxRows={10}
        minRows={3}
        multiline
        onChange={(event) =>
          onChange({ ...draft, message: event.target.value })
        }
        required
        slotProps={{ htmlInput: { maxLength: maxMessageLength } }}
        value={draft.message}
      />
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 1,
          justifyContent: 'flex-end',
          '& .MuiButton-root': { minHeight: 44 },
        }}
      >
        <Button onClick={onCancel} variant="outlined">
          {t('applicationFeedback.cancel')}
        </Button>
        <Button type="submit" variant="contained">
          {submitLabel ?? t('applicationFeedback.post')}
        </Button>
      </Box>
    </Box>
  );
}
