import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from '@mui/material';
import { type ReactElement, useId } from 'react';
import { useTranslation } from 'react-i18next';

interface SendFeedbackDialogProps {
  open: boolean;
  /** True when written text has not been added and will be lost. */
  hasUnfinished: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

/**
 * Confirms sending the feedback, which reopens the application.
 * @param props - Whether the dialog is open and the answers' handlers
 * @returns The confirmation dialog
 */
export function SendFeedbackDialog({
  open,
  hasUnfinished,
  onClose,
  onConfirm,
}: SendFeedbackDialogProps): ReactElement {
  const { t } = useTranslation();
  const id = useId();

  return (
    <Dialog
      aria-describedby={`${id}-description ${id}-unfinished`}
      aria-labelledby={`${id}-title`}
      onClose={onClose}
      open={open}
    >
      <DialogTitle id={`${id}-title`}>
        {t('applicationFeedback.sendDialog.title')}
      </DialogTitle>
      <DialogContent>
        <DialogContentText id={`${id}-description`}>
          {t('applicationFeedback.sendDialog.description')}
        </DialogContentText>
        {hasUnfinished && (
          <Alert id={`${id}-unfinished`} severity="warning" sx={{ mt: 2 }}>
            {t('applicationFeedback.sendDialog.unfinished')}
          </Alert>
        )}
      </DialogContent>
      <DialogActions sx={{ '& .MuiButton-root': { minHeight: 44 } }}>
        <Button autoFocus onClick={onClose} variant="outlined">
          {t('applicationFeedback.sendDialog.no')}
        </Button>
        <Button onClick={onConfirm} variant="contained">
          {t('applicationFeedback.sendDialog.yes')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
