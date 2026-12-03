import {
  Paper,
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
import CaseWorkerActions from './case-worker-actions.js';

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
  const { t } = useTranslation();

  return (
    <TableContainer
      component={Paper}
      sx={{
        '& th, & td': { overflowWrap: 'anywhere', px: 1 },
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
            <TableCell scope="col" sx={{ width: '220px' }}>
              {t('caseworker.management.actions')}
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {workers.map(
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
                  <CaseWorkerActions
                    onDelete={onDelete}
                    onEdit={onEdit}
                    worker={worker}
                  />
                </TableCell>
              </TableRow>
            ),
          )}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
