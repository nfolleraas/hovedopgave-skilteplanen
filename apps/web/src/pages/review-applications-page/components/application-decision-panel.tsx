import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
} from '@mui/material';
import type { TFunction } from 'i18next';
import { type ReactElement, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { decideApplication } from '../../../api/applications.api.js';
import { getApiErrorStatus } from '../../../api/client.api.js';
import { Status } from '../../../constants/domain-enums.js';
import type { ApplicationDecision } from '../../../types/application-review.types.js';
import { getStatusLabels } from '../application-review-labels.js';

interface ApplicationDecisionPanelProps {
  caseNumber: string;
  title: string;
  status: Status;
  onDecided: (status: Status) => void;
}

/**
 * Picks the message for a decision the API did not register.
 * @param t - The translation function
 * @param decision - The attempted decision
 * @param error - The value thrown by the API client
 * @returns The message to show the caseworker
 */
function getDecisionErrorMessage(
  t: TFunction,
  decision: ApplicationDecision,
  error: unknown,
): string {
  switch (getApiErrorStatus(error)) {
    case 404:
      return t('applicationReview.decision.errors.notFound');
    case 409:
      return t('applicationReview.decision.errors.alreadyDecided');
    case undefined:
      // No answer (timeout, lost connection) or an invalid one: the server
      // may already have registered the decision.
      return t('applicationReview.decision.errors.outcomeUnknown');
    default:
      // UC-008 F2 and F3: the decision could not be registered.
      return decision === 'approve'
        ? t('applicationReview.decision.errors.approveFailed')
        : t('applicationReview.decision.errors.rejectFailed');
  }
}

/**
 * Lets the caseworker approve or reject a submitted application after a
 * confirmation (UC-008 steps 6–8 and A1).
 * @param props - The application and a callback for its new status
 * @returns The decision buttons, confirmation dialog and result
 */
export function ApplicationDecisionPanel({
  caseNumber,
  title,
  status,
  onDecided,
}: ApplicationDecisionPanelProps): ReactElement {
  const { t } = useTranslation();
  const id = useId();
  const resultRef = useRef<HTMLDivElement>(null);
  // The decision stays set while the dialog closes, so its text does not
  // change during the closing animation.
  const [pending, setPending] = useState<ApplicationDecision>('approve');
  const [confirming, setConfirming] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string>();
  const [decided, setDecided] = useState<ApplicationDecision | null>(null);
  const approving = pending === 'approve';

  /**
   * Opens the confirmation for a decision.
   * @param decision - The decision to confirm
   * @returns Nothing
   */
  function openConfirmation(decision: ApplicationDecision): void {
    setError(undefined);
    setPending(decision);
    setConfirming(true);
  }

  /**
   * Closes the confirmation unless a request is in progress.
   * @returns Nothing
   */
  function closeConfirmation(): void {
    if (!isSending) setConfirming(false);
  }

  /**
   * Sends the confirmed decision and reports the result.
   * @returns A promise that settles when the request is done
   */
  async function confirmDecision(): Promise<void> {
    if (isSending) return;
    setIsSending(true);
    setError(undefined);
    try {
      const result = await decideApplication(caseNumber, pending);
      setDecided(pending);
      setConfirming(false);
      onDecided(result.status);
    } catch (decisionError) {
      setError(getDecisionErrorMessage(t, pending, decisionError));
    } finally {
      setIsSending(false);
    }
  }

  return (
    <Box
      aria-labelledby={`${id}-heading`}
      component="section"
      sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}
    >
      <Typography component="h2" id={`${id}-heading`} variant="h5">
        {t('applicationReview.decision.heading')}
      </Typography>
      {decided && (
        <Alert ref={resultRef} role="status" severity="success" tabIndex={-1}>
          {decided === 'approve'
            ? t('applicationReview.decision.approved')
            : t('applicationReview.decision.rejected')}
        </Alert>
      )}
      {!decided && status !== Status.InProgress && (
        <Typography>
          {t('applicationReview.decision.notDecidable', {
            status: getStatusLabels(t)[status],
          })}
        </Typography>
      )}
      {status === Status.InProgress && (
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 2,
            justifyContent: { sm: 'flex-end' },
            '& > .MuiButton-root': {
              minHeight: 44,
              flex: { xs: '1 1 auto', sm: '0 0 auto' },
            },
          }}
        >
          <Button
            color="error"
            onClick={() => openConfirmation('reject')}
            variant="outlined"
          >
            {t('applicationReview.decision.reject')}
          </Button>
          <Button
            color="primary"
            onClick={() => openConfirmation('approve')}
            variant="contained"
          >
            {t('applicationReview.decision.approve')}
          </Button>
        </Box>
      )}
      <Dialog
        aria-describedby={`${id}-description`}
        aria-labelledby={`${id}-title`}
        onClose={closeConfirmation}
        open={confirming}
        slotProps={{
          transition: {
            // The decision buttons are gone after a decision, so focus the
            // result instead of returning focus to them.
            onExited: () => resultRef.current?.focus(),
          },
        }}
      >
        <DialogTitle id={`${id}-title`}>
          {approving
            ? t('applicationReview.decision.confirmApproveTitle')
            : t('applicationReview.decision.confirmRejectTitle')}
        </DialogTitle>
        <DialogContent aria-busy={isSending}>
          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}
          <Typography
            color="text.secondary"
            id={`${id}-description`}
            sx={{ overflowWrap: 'anywhere' }}
          >
            {approving
              ? t('applicationReview.decision.confirmApprove', { title })
              : t('applicationReview.decision.confirmReject', { title })}
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            autoFocus
            disabled={isSending}
            onClick={closeConfirmation}
            variant="outlined"
          >
            {t('applicationReview.decision.cancel')}
          </Button>
          <Button
            color={approving ? 'primary' : 'error'}
            disabled={isSending}
            onClick={() => void confirmDecision()}
            variant="contained"
          >
            {approving
              ? isSending
                ? t('applicationReview.decision.approving')
                : t('applicationReview.decision.approve')
              : isSending
                ? t('applicationReview.decision.rejecting')
                : t('applicationReview.decision.reject')}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
