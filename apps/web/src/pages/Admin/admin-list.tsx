import {
  Alert,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { type ReactElement, useEffect, useState } from 'react';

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
export default function AdminList<Row>({
  label,
  columns,
  rowKey,
  loadRows,
}: AdminListProps<Row>): ReactElement {
  const [rows, setRows] = useState<Row[]>();
  const [error, setError] = useState<string>();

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
        setError(undefined);
        try {
          const result = await loadRows(signal);
          if (!signal.aborted) setRows(result);
        } catch {
          if (signal.aborted) return;
          setError(
            'Listen kunne ikke hentes. Genindlæs siden for at prøve igen.',
          );
        }
      }

      void load();
      return controller.abort.bind(controller);
    },
    [loadRows],
  );

  if (error) return <Alert severity="error">{error}</Alert>;
  if (!rows) return <Typography role="status">Henter listen…</Typography>;
  if (!rows.length) {
    return <Typography role="status">Listen er tom.</Typography>;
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
  for (const row of rows) {
    const cells: ReactElement[] = [];
    for (const column of columns) {
      cells.push(
        <TableCell key={column.field}>{String(row[column.field])}</TableCell>,
      );
    }
    body.push(
      <TableRow hover key={String(row[rowKey])}>
        {cells}
      </TableRow>,
    );
  }

  return (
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
        <TableBody>{body}</TableBody>
      </Table>
    </TableContainer>
  );
}
