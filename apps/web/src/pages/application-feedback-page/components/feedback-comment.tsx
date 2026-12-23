import AccountCircleIcon from '@mui/icons-material/AccountCircle';
import { Box, Typography } from '@mui/material';
import { type ReactElement, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { FeedbackMessage } from '../../../types/application-feedback.types.js';
import { formatReadableDate } from '../../../utils/format-date.js';

// About ten lines of body text before the message scrolls.
const maxMessageHeight = 250;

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
  const messageRef = useRef<HTMLParagraphElement>(null);
  const [isScrollable, setIsScrollable] = useState(false);
  const authorName =
    comment.authorName ?? t('applicationFeedback.unknownAuthor');

  // A long message scrolls. Only then can it take focus, so keyboard users can
  // scroll it without an extra tab stop on every short message.
  useLayoutEffect(() => {
    const message = messageRef.current;
    if (!message) return;

    /**
     * Records whether the message is taller than its box.
     * @returns Nothing
     */
    function measure(): void {
      if (!message) return;
      setIsScrollable(message.scrollHeight > message.clientHeight);
    }

    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(message);
    return () => observer.disconnect();
  }, []);

  return (
    <Box sx={{ overflowWrap: 'anywhere' }}>
      <Box sx={{ alignItems: 'center', display: 'flex', gap: 1 }}>
        <AccountCircleIcon aria-hidden="true" color="primary" />
        <Box>
          <Typography sx={{ fontWeight: 600 }} variant="body2">
            {authorName}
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
      <Typography
        aria-label={
          isScrollable
            ? t('applicationFeedback.messageFrom', { author: authorName })
            : undefined
        }
        ref={messageRef}
        role={isScrollable ? 'region' : undefined}
        sx={{
          maxHeight: maxMessageHeight,
          mt: 1,
          overflowY: 'auto',
          whiteSpace: 'pre-wrap',
        }}
        tabIndex={isScrollable ? 0 : undefined}
      >
        {comment.message}
      </Typography>
    </Box>
  );
}
