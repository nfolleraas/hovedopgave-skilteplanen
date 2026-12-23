import { Box, Button, MenuItem, TextField, Typography } from '@mui/material';
import { type ReactElement, useId } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ApplicationType,
  Status,
  type Status as StatusValue,
} from '../../../constants/domain-enums.js';
import {
  type ApplicationFilters,
  allOption,
  type DateOrder,
  defaultApplicationFilters,
} from '../application-filters.js';
import {
  getApplicationTypeLabels,
  getStatusLabels,
} from '../application-review-labels.js';

// The overview only lists these statuses (see the API's reviewListStatuses).
const statusOptions: StatusValue[] = [
  Status.InProgress,
  Status.Approved,
  Status.Rejected,
];

interface ApplicationFilterPanelProps {
  filters: ApplicationFilters;
  onChange: (filters: ApplicationFilters) => void;
}

/**
 * Lets the caseworker filter the overview by type and status and choose the
 * date order. The list updates as soon as a choice changes.
 * @param props - The current filters and a callback for changes
 * @returns The filter panel
 */
export function ApplicationFilterPanel({
  filters,
  onChange,
}: ApplicationFilterPanelProps): ReactElement {
  const { t } = useTranslation();
  const id = useId();
  const statusLabels = getStatusLabels(t);
  const typeLabels = getApplicationTypeLabels(t);
  const isDefault =
    filters.type === defaultApplicationFilters.type &&
    filters.status === defaultApplicationFilters.status &&
    filters.dateOrder === defaultApplicationFilters.dateOrder;

  return (
    <Box
      aria-labelledby={`${id}-heading`}
      component="section"
      sx={{
        border: 1,
        borderColor: 'divider',
        borderRadius: 2,
        p: 2,
        display: 'flex',
        flexDirection: 'column',
        gap: 2,
      }}
    >
      <Typography component="h2" id={`${id}-heading`} variant="h6">
        {t('applicationReview.filters.heading')}
      </Typography>
      <TextField
        id={`${id}-type`}
        label={t('applicationReview.filters.type')}
        onChange={(event) =>
          onChange({
            ...filters,
            type: event.target.value as ApplicationFilters['type'],
          })
        }
        select
        size="small"
        value={filters.type}
      >
        <MenuItem value={allOption}>
          {t('applicationReview.filters.allTypes')}
        </MenuItem>
        {Object.values(ApplicationType).map((type) => (
          <MenuItem key={type} value={type}>
            {typeLabels[type]}
          </MenuItem>
        ))}
      </TextField>
      <TextField
        id={`${id}-status`}
        label={t('applicationReview.filters.status')}
        onChange={(event) =>
          onChange({
            ...filters,
            status: event.target.value as ApplicationFilters['status'],
          })
        }
        select
        size="small"
        value={filters.status}
      >
        <MenuItem value={allOption}>
          {t('applicationReview.filters.allStatuses')}
        </MenuItem>
        {statusOptions.map((status) => (
          <MenuItem key={status} value={status}>
            {statusLabels[status]}
          </MenuItem>
        ))}
      </TextField>
      <TextField
        id={`${id}-date`}
        label={t('applicationReview.filters.dateOrder')}
        onChange={(event) =>
          onChange({ ...filters, dateOrder: event.target.value as DateOrder })
        }
        select
        size="small"
        value={filters.dateOrder}
      >
        <MenuItem value="newest">
          {t('applicationReview.filters.newestFirst')}
        </MenuItem>
        <MenuItem value="oldest">
          {t('applicationReview.filters.oldestFirst')}
        </MenuItem>
      </TextField>
      <Button
        disabled={isDefault}
        onClick={() => onChange(defaultApplicationFilters)}
        sx={{ alignSelf: 'flex-start', minHeight: 44 }}
        variant="outlined"
      >
        {t('applicationReview.filters.reset')}
      </Button>
    </Box>
  );
}
