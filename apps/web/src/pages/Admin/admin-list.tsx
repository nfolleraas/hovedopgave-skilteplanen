import {
  Alert,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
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
  const { t } = useTranslation();
  const [rows, setRows] = useState<Row[]>();
  const [failed, setFailed] = useState(false);
  const [searchValue, setSearchValue] = useState<string>('');

  useEffect(
    /**
     * Loads the records for the current overview.
     * @returns A cleanup function that cancels the request.
     */
    () => {
      const controller = new AbortController();
      const { signal } = controller;

      /**
       * Fetches the records and explains request failures to the user.
       * @returns A promise that resolves after handling the response.
       */
      async function load(): Promise<void> {
        setRows(undefined);
        setFailed(false);
        try {
          const result = await loadRows(signal);
          if (!signal.aborted) setRows(result);
        } catch (error) {
          if (signal.aborted) return;
          reportError('Loading the administration list failed', error);
          setFailed(true);
        }
      }

      void load();
      return controller.abort.bind(controller);
    },
    [loadRows],
  );

  if (failed) return <Alert severity="error">{t('admin.failed')}</Alert>;
  if (!rows) return <Typography role="status">{t('admin.loading')}</Typography>;
  if (!rows.length) {
    return <Typography role="status">{t('admin.empty')}</Typography>;
  }

  const headers: ReactElement[] = [];
  for (const column of columns) {
    headers.push(
      <TableCell key={column.field} scope="col" sx={{ fontWeight: 600 }}>
        {column.label}
      </TableCell>,
    );
  }

  const body: ReactElement[] = [];
  const query = searchValue.toLowerCase();
  for (const row of rows) {
    if (
      query &&
      !row.name.toLowerCase().includes(query) &&
      !row.email.toLowerCase().includes(query) &&
      !row.phoneNumber?.includes(query)
    ) {
      continue;
    }
    const cells: ReactElement[] = [];
    for (const column of columns) {
      const value = row[column.field];
      cells.push(
        <TableCell key={column.field}>
          {typeof value === 'boolean'
            ? t(
                value
                  ? 'caseworker.management.yes'
                  : 'caseworker.management.no',
              )
            : String(value)}
        </TableCell>,
      );
    }
    body.push(
      <TableRow hover key={String(row[rowKey])}>
        {cells}
      </TableRow>,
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
