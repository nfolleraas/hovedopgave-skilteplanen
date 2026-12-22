import { Alert, Button, Stack, Typography } from '@mui/material';
import { type ReactElement, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLoaderData } from 'react-router';
import { getCaseWorkers } from '../../../api/case-workers.api.js';
import type { AuthSession } from '../../../types/auth.types.js';
import type { CaseWorker } from '../../../types/case-worker.types.js';
import CaseWorkerDirectory from './case-worker-directory.js';
import CreateCaseWorkerForm from './create-case-worker-form.js';
import DeleteCaseWorkerDialog from './delete-case-worker-dialog.js';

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
  const administratorMunicipalityId =
    useLoaderData<AuthSession>()?.actor === 'ADMINISTRATOR'
      ? municipalityId
      : undefined;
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
  // biome-ignore lint/correctness/useExhaustiveDependencies: Retry requests a fresh list without changing the municipality.
  useEffect(
    /**
     * Fetches the list for this view and cancels it when the view closes.
     * @returns The cleanup callback that aborts the request
     */
    function loadWorkers() {
      const controller = new AbortController();
      let ignore = false;

      /**
       * Rejects a list belonging to a different municipality than the URL.
       * @returns Nothing
       */
      async function load(): Promise<void> {
        try {
          const list = await getCaseWorkers(
            controller.signal,
            administratorMunicipalityId,
          );
          if (ignore) return;
          const hasOutsideCaseworker = list.some(
            /**
             * Checks whether a returned caseworker belongs to another municipality.
             * @param worker - The caseworker returned by the API
             * @returns Whether the caseworker is outside the selected municipality
             */
            (worker) => worker.municipalityId !== municipalityId,
          );
          if (hasOutsideCaseworker) {
            setLoadError(true);
            return;
          }
          setWorkers(list);
        } catch {
          if (!ignore) setLoadError(true);
        }
      }

      void load();
      /**
       * Cancels the request when the effect is replaced or the page closes.
       * @returns Nothing
       */
      return function cancelRequest(): void {
        ignore = true;
        controller.abort();
      };
    },
    [municipalityId, loadAttempt, administratorMunicipalityId],
  );

  /**
   * Clears the error and requests the list again.
   * @returns Nothing
   */
  function retry(): void {
    setLoadError(false);
    setLoadAttempt(
      /**
       * Advances the reload counter to trigger a fresh request.
       * @param attempt - The previous reload counter
       * @returns The next reload counter
       */
      (attempt) => attempt + 1,
    );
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
    setDeletedName(undefined);
    setDeleting(worker);
  }

  /**
   * Clears the selection when the deletion dialog closes.
   * @returns Nothing
   */
  function closeDeleteDialog(): void {
    setDeleting(undefined);
  }

  /**
   * Removes the deleted row and announces the result.
   * @param worker - The caseworker successfully deleted by the API
   * @returns Nothing
   */
  function showDeleted(worker: CaseWorker): void {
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
           * @param item - The caseworker to compare
           * @returns Whether to keep the caseworker
           */
          (item) => item.employeeNumber !== worker.employeeNumber,
        ),
    );
    setCreatedName(undefined);
    setUpdatedName(undefined);
    setDeletedName(worker.name);
    closeDeleteDialog();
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
        <CaseWorkerDirectory
          onDelete={openDeleteDialog}
          onEdit={openEditForm}
          workers={workers}
        />
      )}
      {editing && (
        <CreateCaseWorkerForm
          administratorMunicipalityId={administratorMunicipalityId}
          onCancel={closeForm}
          onSaved={showUpdated}
          worker={editing}
        />
      )}
      {creating && (
        <CreateCaseWorkerForm
          administratorMunicipalityId={administratorMunicipalityId}
          onCancel={closeForm}
          onSaved={showCreated}
        />
      )}
      {deleting && (
        <DeleteCaseWorkerDialog
          administratorMunicipalityId={administratorMunicipalityId}
          onClose={closeDeleteDialog}
          onDeleted={showDeleted}
          worker={deleting}
        />
      )}
    </Stack>
  );
}
