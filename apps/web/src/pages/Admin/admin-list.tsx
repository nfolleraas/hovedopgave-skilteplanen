import {
  Alert,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
  TextField,
  Typography,
} from '@mui/material';
import { type ReactElement, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { reportError } from '../../lib/report-error.js';

type Contact = {
  name: string;
  email: string;
  phoneNumber?: string;
};

type AdminListProps<Row> = {
  label: string;
  columns: readonly {
    field: keyof Row & string;
    label: string;
  }[];
  rowKey: keyof Row;
  loadRows: (signal: AbortSignal) => Promise<Row[]>;
};

/**
 * Loads records while the current overview is active.
 * @param loadRows - The request for the selected overview.
 * @returns The records and request failure status.
 */
function useAdminRows<Row>(loadRows: AdminListProps<Row>['loadRows']) {
  const [rows, setRows] = useState<Row[]>();
  const [failed, setFailed] = useState(false);

  useEffect(
    /**
     * Loads the records for the current overview.
     * @returns A cleanup function that cancels the request.
     */
    () => {
      const controller = new AbortController();
      let ignore = false;

      /**
       * Fetches the records and explains request failures to the user.
       * @returns A promise that resolves after handling the response.
       */
      async function load(): Promise<void> {
        setRows(undefined);
        setFailed(false);
        try {
          const result = await loadRows(controller.signal);
          if (!ignore) setRows(result);
        } catch (error) {
          if (!ignore) {
            reportError('Loading the administration list failed', error);
            setFailed(true);
          }
        }
      }

      void load();
      /**
       * Cancels the request when the overview changes or unmounts.
       * @returns Nothing.
       */
      return () => {
        ignore = true;
        controller.abort();
      };
    },
    [loadRows],
  );

  return { rows, failed };
}

/**
 * Checks whether a contact matches the search field.
 * @param row - The contact to search.
 * @param query - The lowercase search text.
 * @returns Whether the contact should be visible.
 */
function matchesContact(row: Contact, query: string): boolean {
  return (
    !query ||
    row.name.toLowerCase().includes(query) ||
    row.email.toLowerCase().includes(query) ||
    row.phoneNumber?.includes(query) === true
  );
}

/**
 * Renders the selected contact fields with localized boolean values.
 * @param props - The contact and its visible columns.
 * @returns One administration table row.
 */
function AdminRow<Row>({
  row,
  columns,
}: {
  row: Row;
  columns: AdminListProps<Row>['columns'];
}): ReactElement {
  const { t } = useTranslation();
  const cells: ReactElement[] = [];
  for (const column of columns) {
    const value = row[column.field];
    cells.push(
      <TableCell key={column.field}>
        {typeof value === 'boolean'
          ? t(value ? 'caseworker.management.yes' : 'caseworker.management.no')
          : String(value)}
      </TableCell>,
    );
  }
  return <TableRow hover>{cells}</TableRow>;
}

type Sort<Row> = {
  field: keyof Row;
  direction: 'asc' | 'desc';
};

/**
 * Orders contacts by the selected column without changing the loaded rows.
 * @param rows - The contacts in their original order.
 * @param sort - The active column and direction, if selected.
 * @param language - The interface language for text comparisons.
 * @returns The contacts in display order.
 */
function sortRows<Row>(
  rows: Row[],
  sort: Sort<Row> | undefined,
  language: string,
): Row[] {
  if (!sort) return rows;
  const collator = new Intl.Collator(language, { numeric: true });
  const factor = sort.direction === 'asc' ? 1 : -1;
  return rows.toSorted(
    /**
     * Compares two contacts by the selected field.
     * @param left - The first contact.
     * @param right - The second contact.
     * @returns The relative order of the contacts.
     */
    (left, right) =>
      factor *
      collator.compare(String(left[sort.field]), String(right[sort.field])),
  );
}

/**
 * Displays selected fields from administration records in a labelled table.
 * @param props - The table label, visible columns, unique key field, and row loader.
 * @returns The administration table.
 */
export default function AdminList<Row extends Contact>({
  label,
  columns,
  rowKey,
  loadRows,
}: AdminListProps<Row>): ReactElement {
  const { t, i18n } = useTranslation();
  const { rows, failed } = useAdminRows(loadRows);
  const [sort, setSort] = useState<Sort<Row>>();
  const [searchValue, setSearchValue] = useState<string>('');

  if (failed) return <Alert severity="error">{t('admin.failed')}</Alert>;
  if (!rows) return <Typography role="status">{t('admin.loading')}</Typography>;
  if (!rows.length) {
    return <Typography role="status">{t('admin.empty')}</Typography>;
  }

  const headers: ReactElement[] = [];
  for (const column of columns) {
    const active = sort?.field === column.field;
    const direction = active ? sort.direction : 'asc';

    /**
     * Starts a new column ascending or reverses the active column.
     * @returns Nothing.
     */
    function toggleSort(): void {
      setSort({
        field: column.field,
        direction: active && direction === 'asc' ? 'desc' : 'asc',
      });
    }

    headers.push(
      <TableCell
        key={column.field}
        scope="col"
        sortDirection={active && direction}
        sx={{ fontWeight: 600 }}
      >
        <TableSortLabel
          active={active}
          direction={direction}
          onClick={toggleSort}
        >
          {column.label}
        </TableSortLabel>
      </TableCell>,
    );
  }

  const body: ReactElement[] = [];
  const query = searchValue.toLowerCase();
  for (const row of sortRows(rows, sort, i18n.language)) {
    if (!matchesContact(row, query)) continue;
    body.push(
      <AdminRow columns={columns} key={String(row[rowKey])} row={row} />,
    );
  }

  return (
    <Stack sx={{ width: '100%', flexDirection: 'column', gap: '3vh' }}>
      <TextField
        label={t('admin.search')}
        onChange={
          /**
           * Updates the contact search as the user types.
           * @param event - The search field change.
           * @returns Nothing.
           */
          (event) => setSearchValue(event.target.value)
        }
        sx={{ border: '1px solid black', borderRadius: '10px' }}
        value={searchValue}
      ></TextField>
      <TableContainer
        sx={{
          border: '1px solid black',
          borderRadius: 2,
          bgcolor: '#FFFFFF',
          boxSizing: 'border-box',
        }}
      >
        <Table
          aria-label={label}
          size="small"
          sx={{
            '& .MuiTableCell-root': {
              py: 1.5,
              px: { xs: 1, sm: 2 },
              overflowWrap: 'anywhere',
              borderColor: '#E5E7EB',
            },
          }}
        >
          <TableHead sx={{ bgcolor: '#F5F5F5' }}>
            <TableRow>{headers}</TableRow>
          </TableHead>
          <TableBody>
            {body.length ? (
              body
            ) : (
              <TableRow>
                <TableCell align="center" colSpan={columns.length}>
                  <Typography
                    component="h5"
                    sx={{ padding: '3%', fontStyle: 'italic' }}
                    variant="h6"
                  >
                    {t('admin.noResults')}
                  </Typography>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Stack>
  );
}
