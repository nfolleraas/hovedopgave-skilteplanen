import { Button, Stack } from '@mui/material';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { CaseWorker } from '../../../types/case-worker.types.js';

interface CaseWorkerActionsProps {
  worker: CaseWorker;
  onDelete: (worker: CaseWorker) => void;
  onEdit: (worker: CaseWorker) => void;
}

/**
 * Displays the edit and delete actions for a caseworker.
 * @param props - The caseworker and the action callbacks
 * @returns The caseworker action buttons
 */
export default function CaseWorkerActions({
  worker,
  onDelete,
  onEdit,
}: CaseWorkerActionsProps): ReactElement {
  const { t } = useTranslation();

  return (
    <Stack direction="row" spacing={1}>
      <Button
        aria-label={t('caseworker.management.deleteNamed', {
          name: worker.name,
        })}
        color="error"
        onClick={
          /**
           * Requests confirmation before deleting the row.
           * @returns Nothing
           */
          () => onDelete(worker)
        }
        size="small"
        sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}
        variant="outlined"
      >
        {t('caseworker.management.delete')}
      </Button>
      <Button
        aria-label={t('caseworker.management.updateNamed', {
          name: worker.name,
        })}
        onClick={
          /**
           * Opens the caseworker for editing.
           * @returns Nothing
           */
          () => onEdit(worker)
        }
        size="small"
        sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}
        variant="contained"
      >
        {t('caseworker.management.updateAction')}
      </Button>
    </Stack>
  );
}
