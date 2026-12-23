import { Box, Paper, Typography } from '@mui/material';
import { type ReactElement, type ReactNode, useId } from 'react';
import type { FeedbackTarget } from '../../../types/application-feedback.types.js';
import type { FeedbackEditor } from '../use-application-feedback.js';
import { FeedbackField } from './feedback-field.js';

// The feedback sits in the side column that MasterDetailGrid reserves. The gap
// covers the content's padding and the space between the two columns.
const feedbackWidth = 280;
const feedbackGap = 64;

interface ReviewItemProps {
  heading: string;
  headingLevel: 'h3' | 'h4';
  target: FeedbackTarget;
  /** Left out in the summary, where the application is only read. */
  feedback?: FeedbackEditor;
  children: ReactNode;
}

/**
 * Shows one part of the application with its feedback in the side column, or
 * under the part on smaller screens.
 * @param props - The heading, content, and feedback for the part
 * @returns The titled card and its feedback
 */
export function ReviewItem({
  heading,
  headingLevel,
  target,
  feedback,
  children,
}: ReviewItemProps): ReactElement {
  const headingId = useId();

  return (
    <Box
      aria-labelledby={headingId}
      component="section"
      sx={{
        alignItems: { lg: 'flex-start' },
        display: 'flex',
        flexDirection: { xs: 'column', lg: 'row' },
        gap: { xs: 1, lg: 0 },
      }}
    >
      <Paper
        sx={{
          borderRadius: 2,
          display: 'flex',
          flex: { lg: '1 1 0' },
          flexDirection: 'column',
          gap: 2,
          minWidth: 0,
          p: 2,
        }}
        variant="outlined"
      >
        <Typography
          component={headingLevel}
          id={headingId}
          sx={{ overflowWrap: 'anywhere' }}
          variant="h6"
        >
          {heading}
        </Typography>
        {children}
      </Paper>
      {feedback && (
        <Box
          sx={{
            flexShrink: 0,
            // The negative margin moves the box out of the content, while its
            // height still keeps it from overlapping the next item's feedback.
            ml: { lg: `${feedbackGap}px` },
            mr: { lg: `-${feedbackWidth + feedbackGap}px` },
            width: { lg: feedbackWidth },
            '&:empty': { display: 'none' },
          }}
        >
          <FeedbackField feedback={feedback} target={target} />
        </Box>
      )}
    </Box>
  );
}
