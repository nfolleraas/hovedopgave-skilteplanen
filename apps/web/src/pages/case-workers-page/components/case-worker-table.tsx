import {
  Button,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
} from '@mui/material';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { CaseWorker } from '../../../types/case-worker.types.js';

interface CaseWorkerTableProps {
  workers: CaseWorker[];
  onDelete: (worker: CaseWorker) => void;
  onEdit: (worker: CaseWorker) => void;
}

/**
 * Displays the municipality’s caseworkers and their available actions.
 * @param props - The caseworkers and row action callbacks
 * @returns The caseworker table
 */
export default function CaseWorkerTable({
  workers,
  onDelete,
  onEdit,
}: CaseWorkerTableProps): ReactElement {
  const { t, i18n } = useTranslation();
  const sortedWorkers = workers.toSorted(
    /**
     * Orders names in the current language and breaks ties by employee number.
     * @param left - The first caseworker
     * @param right - The second caseworker
     * @returns The comparison result
     */
    (left, right) =>
      left.name.localeCompare(right.name, i18n.language) ||
      left.employeeNumber.localeCompare(right.employeeNumber),
  );

  return (
    <TableContainer
      component={Paper}
      sx={{
        '& th, & td': { overflowWrap: 'anywhere', px: { xs: 0.5, sm: 1 } },
      }}
      variant="outlined"
    >
      <Table
        aria-label={t('caseworker.management.title')}
        sx={{ tableLayout: 'fixed' }}
      >
        <TableHead sx={{ bgcolor: '#F7F9FC' }}>
          <TableRow>
            <TableCell scope="col" sx={{ overflowWrap: 'anywhere' }}>
              {t('caseworker.management.employeeNumber')}
            </TableCell>
            <TableCell scope="col">{t('caseworker.management.name')}</TableCell>
            <TableCell scope="col" sx={{ width: '30%' }}>
              {t('caseworker.management.email')}
            </TableCell>
            <TableCell scope="col" sx={{ overflowWrap: 'anywhere' }}>
              {t('caseworker.management.superUser')}
            </TableCell>
            <TableCell
              scope="col"
              sx={{ width: { xs: '32%', sm: '24%', md: '220px' } }}
            >
              {t('caseworker.management.actions')}
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {sortedWorkers.map(
            /**
             * Renders the caseworker details and available actions.
             * @param worker - The caseworker to display
             * @returns The table row
             */
            (worker) => (
              <TableRow key={worker.employeeNumber}>
                <TableCell component="th" scope="row">
                  {worker.employeeNumber}
                </TableCell>
                <TableCell>{worker.name}</TableCell>
                <TableCell>{worker.email}</TableCell>
                <TableCell>
                  {worker.isSuperUser
                    ? t('caseworker.management.yes')
                    : t('caseworker.management.no')}
                </TableCell>
                <TableCell>
                  <Stack direction={{ xs: 'column', md: 'row' }} spacing={1}>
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
                      sx={{ minWidth: 0, overflowWrap: 'anywhere' }}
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
                      sx={{ minWidth: 0, overflowWrap: 'anywhere' }}
                      variant="contained"
                    >
                      {t('caseworker.management.updateAction')}
                    </Button>
                  </Stack>
                </TableCell>
              </TableRow>
            ),
          )}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
