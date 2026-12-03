import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Typography,
} from '@mui/material';
import { type ReactElement, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  deleteCaseWorker,
  getCaseWorkers,
} from '../../../api/case-workers.api.js';
import type { CaseWorker } from '../../../types/case-worker.types.js';
import CaseWorkerTable from './case-worker-table.js';
import CreateCaseWorkerForm from './create-case-worker-form.js';

/**
 * Shows the municipality’s caseworkers and manages edits to the list.
 * @param props - The municipality whose caseworkers to display
 * @returns The caseworker management view
 */
export default function CaseWorkerList({
  municipalityId,
}: {
  municipalityId: number;
}): ReactElement {
  const { t } = useTranslation();
  const [workers, setWorkers] = useState<CaseWorker[]>();
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<CaseWorker>();
  const [createdName, setCreatedName] = useState<string>();
  const [updatedName, setUpdatedName] = useState<string>();
  const [deletedName, setDeletedName] = useState<string>();
  const createButton = useRef<HTMLButtonElement>(null);

  useEffect(
    /**
     * Focuses the create action after the deleted row leaves the page.
     * @returns Nothing
     */
    function focusAfterDeletion(): void {
      if (deletedName) createButton.current?.focus();
    },
    [deletedName],
  );
  const [deleting, setDeleting] = useState<CaseWorker>();
  const [deletePending, setDeletePending] = useState(false);
  const [deleteError, setDeleteError] = useState<
    'forbidden' | 'conflict' | 'save'
  >();

  // biome-ignore lint/correctness/useExhaustiveDependencies: Retry requests a fresh list without changing the municipality.
  useEffect(
    /**
     * Fetches the list for this view and cancels it when the view closes.
     * @returns The cleanup callback that aborts the request
     */
    function loadWorkers() {
      const controller = new AbortController();

      /**
       * Rejects a list belonging to a different municipality than the URL.
       * @returns Nothing
       */
      async function load(): Promise<void> {
        try {
          const list = await getCaseWorkers(controller.signal);
          if (controller.signal.aborted) return;
          if (list.some((worker) => worker.municipalityId !== municipalityId)) {
            setLoadError(true);
            return;
          }
          setWorkers(list);
        } catch {
          if (!controller.signal.aborted) setLoadError(true);
        }
      }

      void load();
      /**
       * Cancels the request when the effect is replaced or the page closes.
       * @returns Nothing
       */
      return function cancelRequest(): void {
        controller.abort();
      };
    },
    [municipalityId, loadAttempt],
  );

  /**
   * Clears the error and requests the list again.
   * @returns Nothing
   */
  function retry(): void {
    setLoadError(false);
    setLoadAttempt((attempt) => attempt + 1);
  }

  /**
   * Opens a fresh creation form.
   * @returns Nothing
   */
  function openForm(): void {
    setCreating(true);
    setDeletedName(undefined);
    setCreatedName(undefined);
    setUpdatedName(undefined);
  }

  /**
   * Closes the dialog and clears the selected caseworker.
   * @returns Nothing
   */
  function closeForm(): void {
    setCreating(false);
    setEditing(undefined);
  }

  /**
   * Opens the form for the selected caseworker.
   * @param worker - The caseworker to edit
   * @returns Nothing
   */
  function openEditForm(worker: CaseWorker): void {
    setEditing(worker);
    setDeletedName(undefined);
    setUpdatedName(undefined);
  }

  /**
   * Opens the confirmation dialog for the selected caseworker.
   * @param worker - The caseworker to delete
   * @returns Nothing
   */
  function openDeleteDialog(worker: CaseWorker): void {
    setDeleteError(undefined);
    setDeletedName(undefined);
    setDeleting(worker);
  }

  /**
   * Deletes the selected caseworker after confirmation.
   * @returns Nothing
   */
  async function confirmDelete(): Promise<void> {
    if (!deleting || deletePending) return;

    const employeeNumber = deleting.employeeNumber;
    setDeletePending(true);
    setDeleteError(undefined);
    try {
      await deleteCaseWorker(employeeNumber);
      setWorkers(
        /**
         * Removes the deleted caseworker from the current list.
         * @param current - The current caseworkers
         * @returns The caseworkers remaining in the list
         */
        (current) =>
          current?.filter(
            /**
             * Keeps caseworkers other than the deleted row.
             * @param worker - The caseworker to compare
             * @returns Whether to keep the caseworker
             */
            (worker) => worker.employeeNumber !== employeeNumber,
          ),
      );
      setCreatedName(undefined);
      setUpdatedName(undefined);
      setDeletedName(deleting.name);
      setDeleting(undefined);
    } catch (error) {
      if (error instanceof Error && error.name === 'HttpError403') {
        setDeleteError('forbidden');
      } else if (error instanceof Error && error.name === 'HttpError409') {
        setDeleteError('conflict');
      } else {
        setDeleteError('save');
      }
    } finally {
      setDeletePending(false);
    }
  }

  /**
   * Closes the dialog when there is no deletion request in progress.
   * @returns Nothing
   */
  function closeDeleteDialog(): void {
    if (!deletePending) setDeleting(undefined);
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
   * Displays the newly saved caseworker in the list.
   * @param worker - The newly saved caseworker
   * @returns Nothing
   */
  function showCreated(worker: CaseWorker): void {
    setWorkers([...(workers ?? []), worker]);
    setCreatedName(worker.name);
    closeForm();
  }

  /**
   * Replaces the edited row with the saved caseworker and closes the form.
   * @param worker - The updated caseworker returned by the API
   * @returns Nothing
   */
  function showUpdated(worker: CaseWorker): void {
    setWorkers(
      /**
       * Replaces the matching caseworker in the current list.
       * @param current - The current caseworkers
       * @returns The list containing the saved caseworker
       */
      (current) =>
        current?.map(
          /**
           * Substitutes the saved caseworker for their previous row.
           * @param item - The caseworker from the list
           * @returns The caseworker to display
           */
          (item) =>
            item.employeeNumber === worker.employeeNumber ? worker : item,
        ),
    );
    setUpdatedName(worker.name);
    closeForm();
  }

  if (loadError) {
    return (
      <Stack spacing={2} sx={{ alignItems: 'flex-start' }}>
        <Alert severity="error">{t('caseworker.management.loadError')}</Alert>
        <Button onClick={retry} variant="outlined">
          {t('caseworker.management.retry')}
        </Button>
      </Stack>
    );
  }

  if (!workers)
    return (
      <Typography role="status">
        {t('caseworker.management.loading')}
      </Typography>
    );

  return (
    <Stack spacing={3}>
      <Button
        onClick={openForm}
        ref={createButton}
        sx={{ alignSelf: 'flex-start' }}
        variant="contained"
      >
        {t('caseworker.management.create')}
      </Button>
      {createdName && (
        <Alert role="status" severity="success">
          {t('caseworker.management.created', { name: createdName })}
        </Alert>
      )}
      {updatedName && (
        <Alert role="status" severity="success">
          {t('caseworker.management.updated', { name: updatedName })}
        </Alert>
      )}
      {deletedName && (
        <Alert role="status" severity="success">
          {t('caseworker.management.deleted', { name: deletedName })}
        </Alert>
      )}
      {workers.length === 0 ? (
        <Typography>{t('caseworker.management.empty')}</Typography>
      ) : (
        <CaseWorkerTable
          onDelete={openDeleteDialog}
          onEdit={openEditForm}
          workers={workers}
        />
      )}
      {editing && (
        <CreateCaseWorkerForm
          onCancel={closeForm}
          onSaved={showUpdated}
          worker={editing}
        />
      )}
      {creating && (
        <CreateCaseWorkerForm onCancel={closeForm} onSaved={showCreated} />
      )}
      {deleting && (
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
                name: deleting.name,
              })
            )}
          </DialogContent>
          <DialogActions sx={{ p: 2 }}>
            <Button
              disabled={deletePending}
              onClick={closeDeleteDialog}
              ref={deleteError ? focusDeleteCancel : undefined}
              variant="outlined"
            >
              {t('caseworker.management.cancel')}
            </Button>
            {!deleteError && (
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
      )}
    </Stack>
  );
}
