import {
  Box,
  Paper,
  Stack,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { CaseWorker } from '../../../types/case-worker.types.js';
import CaseWorkerActions from './case-worker-actions.js';
import CaseWorkerTable from './case-worker-table.js';

interface CaseWorkerDirectoryProps {
  workers: CaseWorker[];
  onDelete: (worker: CaseWorker) => void;
  onEdit: (worker: CaseWorker) => void;
}

/**
 * Presents the sorted caseworkers in a table or as cards at narrower widths.
 * @param props - The caseworkers and the action callbacks
 * @returns The responsive caseworker directory
 */
export default function CaseWorkerDirectory({
  workers,
  onDelete,
  onEdit,
}: CaseWorkerDirectoryProps): ReactElement {
  const theme = useTheme();
  const showTable = useMediaQuery(theme.breakpoints.up('lg'));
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

  if (showTable) {
    return (
      <CaseWorkerTable
        onDelete={onDelete}
        onEdit={onEdit}
        workers={sortedWorkers}
      />
    );
  }

  return (
    <Stack
      aria-label={t('caseworker.management.title')}
      component="ul"
      spacing={2}
      sx={{ listStyle: 'none', m: 0, p: 0 }}
    >
      {sortedWorkers.map(
        /**
         * Displays the contact details and actions for a caseworker.
         * @param worker - The caseworker to display
         * @returns The caseworker card
         */
        (worker) => (
          <Paper
            component="li"
            key={worker.employeeNumber}
            sx={{ minWidth: 0, p: 2 }}
            variant="outlined"
          >
            <Stack spacing={2}>
              <Typography
                component="h2"
                sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}
                variant="h6"
              >
                {worker.name}
              </Typography>
              <Box
                component="dl"
                sx={{
                  display: 'grid',
                  gridTemplateColumns: {
                    xs: 'minmax(0, 1fr)',
                    sm: 'repeat(2, minmax(0, 1fr))',
                  },
                  gap: 1.5,
                  m: 0,
                  overflowWrap: 'anywhere',
                }}
              >
                {[
                  [
                    t('caseworker.management.employeeNumber'),
                    worker.employeeNumber,
                  ],
                  [t('caseworker.management.email'), worker.email],
                  [
                    t('caseworker.management.superUser'),
                    worker.isSuperUser
                      ? t('caseworker.management.yes')
                      : t('caseworker.management.no'),
                  ],
                ].map(
                  /**
                   * Renders the field label and its value together.
                   * @param options - The translated field label and displayed value
                   * @returns The description-list field
                   */
                  ([label, value]) => (
                    <Box key={label}>
                      <Typography
                        color="text.secondary"
                        component="dt"
                        variant="body2"
                      >
                        {label}
                      </Typography>
                      <Typography component="dd" sx={{ m: 0 }}>
                        {value}
                      </Typography>
                    </Box>
                  ),
                )}
              </Box>
              <CaseWorkerActions
                onDelete={onDelete}
                onEdit={onEdit}
                worker={worker}
              />
            </Stack>
          </Paper>
        ),
      )}
    </Stack>
  );
}
