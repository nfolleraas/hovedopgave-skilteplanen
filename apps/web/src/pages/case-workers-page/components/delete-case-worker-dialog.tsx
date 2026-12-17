import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
} from '@mui/material';
import { type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { deleteCaseWorker } from '../../../api/case-workers.api.js';
import type { CaseWorker } from '../../../types/case-worker.types.js';

interface DeleteCaseWorkerDialogProps {
  administratorMunicipalityId?: number;
  onClose: () => void;
  onDeleted: (worker: CaseWorker) => void;
  worker: CaseWorker;
}

/**
 * Moves focus to the remaining dialog action after a deletion error.
 * @param button - The dialog’s cancel button
 * @returns Nothing
 */
function focusDeleteCancel(button: HTMLButtonElement | null): void {
  button?.focus();
}

/**
 * Confirms deletion and reports the result of the caseworker API request.
 * @param props - The selected caseworker and dialog callbacks
 * @returns The caseworker deletion dialog
 */
export default function DeleteCaseWorkerDialog({
  administratorMunicipalityId,
  onClose,
  onDeleted,
  worker,
}: DeleteCaseWorkerDialogProps): ReactElement {
  const { t } = useTranslation();
  const [deletePending, setDeletePending] = useState(false);
  const [deleteError, setDeleteError] = useState<
    'forbidden' | 'conflict' | 'save'
  >();

  /**
   * Deletes the caseworker and reports success or the applicable failure.
   * @returns Nothing
   */
  async function confirmDelete(): Promise<void> {
    if (deletePending) return;

    setDeleteError(undefined);
    setDeletePending(true);
    try {
      await deleteCaseWorker(
        worker.employeeNumber,
        administratorMunicipalityId,
      );
    } catch (error) {
      if (error instanceof Error && error.name === 'HttpError403') {
        setDeleteError('forbidden');
      } else if (error instanceof Error && error.name === 'HttpError409') {
        setDeleteError('conflict');
      } else {
        setDeleteError('save');
      }
      return;
    } finally {
      setDeletePending(false);
    }
    onDeleted(worker);
  }

  const canRetry = deleteError !== 'forbidden' && deleteError !== 'conflict';

  /**
   * Closes the dialog when there is no deletion request in progress.
   * @returns Nothing
   */
  function closeDeleteDialog(): void {
    if (!deletePending) onClose();
  }

  return (
    <Dialog
      aria-labelledby="delete-caseworker-title"
      fullWidth
      maxWidth="xs"
      onClose={closeDeleteDialog}
      open
    >
      <DialogTitle id="delete-caseworker-title">
        {t('caseworker.management.deleteTitle')}
      </DialogTitle>
      <DialogContent>
        {deleteError ? (
          <Alert severity="error">
            {
              {
                forbidden: t('caseworker.management.deleteForbidden'),
                conflict: t('caseworker.management.deleteConflict'),
                save: t('caseworker.management.deleteSave'),
              }[deleteError]
            }
          </Alert>
        ) : (
          t('caseworker.management.deleteConfirmation', {
            name: worker.name,
          })
        )}
      </DialogContent>
      <DialogActions sx={{ p: 2 }}>
        <Button
          disabled={deletePending}
          onClick={closeDeleteDialog}
          ref={canRetry ? undefined : focusDeleteCancel}
          variant="outlined"
        >
          {t('caseworker.management.cancel')}
        </Button>
        {canRetry && (
          <Button
            color="error"
            disabled={deletePending}
            onClick={confirmDelete}
            variant="contained"
          >
            {deletePending
              ? t('caseworker.management.deleting')
              : t('caseworker.management.delete')}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
