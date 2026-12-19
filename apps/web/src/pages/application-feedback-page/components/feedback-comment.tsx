import AccountCircleIcon from '@mui/icons-material/AccountCircle';
import { Box, Typography } from '@mui/material';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { FeedbackMessage } from '../../../types/application-feedback.types.js';
import { formatReadableDate } from '../../../utils/format-date.js';

/**
 * Shows who wrote a message, when, and what it says.
 * @param props - The message to show
 * @returns The message with its author and date
 */
export function FeedbackComment({
  comment,
}: {
  comment: FeedbackMessage;
}): ReactElement {
  const { t, i18n } = useTranslation();

  return (
    <Box sx={{ overflowWrap: 'anywhere' }}>
      <Box sx={{ alignItems: 'center', display: 'flex', gap: 1 }}>
        <AccountCircleIcon aria-hidden="true" color="primary" />
        <Box>
          <Typography sx={{ fontWeight: 600 }} variant="body2">
            {comment.authorName ?? t('applicationFeedback.unknownAuthor')}
          </Typography>
          <Typography
            color="text.secondary"
            component="time"
            dateTime={comment.createdAt}
            variant="body2"
          >
            {formatReadableDate(comment.createdAt, i18n.resolvedLanguage)}
          </Typography>
        </Box>
      </Box>
      <Typography sx={{ mt: 1, whiteSpace: 'pre-wrap' }}>
        {comment.message}
      </Typography>
    </Box>
  );
}
