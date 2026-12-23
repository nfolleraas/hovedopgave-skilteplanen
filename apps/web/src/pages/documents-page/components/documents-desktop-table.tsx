import {
  Button,
  Link,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
  Typography,
} from '@mui/material';
import type { JSX } from 'react';
import { useTranslation } from 'react-i18next';
import {
  formatReadableDate,
  formatReadableTime,
} from '../../../utils/format-date.js';
import type { Document, DocumentType } from '../document.types.js';
import type {
  SortColumn,
  SortDirection,
} from '../hooks/use-document-sorting.js';

type DocumentsDesktopTableProps = {
  documents: Document[];
  documentTypeLabels: Record<DocumentType, string>;
  titleId: string;
  onPreview: (document: Document) => void;
  /** Left out when the documents are only read. */
  onDelete?: (document: Document) => void;
  sortColumn: SortColumn;
  sortDirection: SortDirection;
  onSort: (column: SortColumn) => void;
};

/**
 * Renders document rows and sortable column headers on wide screens.
 * @param props - The sorted documents, labels, sorting state, and action callbacks
 * @returns The responsive document table
 */
export default function DocumentsDesktopTable({
  documents,
  documentTypeLabels,
  titleId,
  sortColumn,
  sortDirection,
  onSort,
  onPreview,
  onDelete,
}: DocumentsDesktopTableProps): JSX.Element {
  const { t } = useTranslation();

  return (
    <TableContainer sx={{ display: { xs: 'none', md: 'block' } }}>
      <Table aria-labelledby={titleId} sx={{ tableLayout: 'fixed' }}>
        <TableHead>
          <TableRow>
            <TableCell
              sortDirection={sortColumn === 'name' ? sortDirection : false}
              sx={{ width: '35%' }}
            >
              <TableSortLabel
                active={sortColumn === 'name'}
                direction={sortColumn === 'name' ? sortDirection : 'asc'}
                onClick={() => onSort('name')}
              >
                {t('documents.table.name')}
              </TableSortLabel>
            </TableCell>
            <TableCell
              sortDirection={
                sortColumn === 'documentType' ? sortDirection : false
              }
              sx={{ width: '20%' }}
            >
              <TableSortLabel
                active={sortColumn === 'documentType'}
                direction={
                  sortColumn === 'documentType' ? sortDirection : 'asc'
                }
                onClick={() => onSort('documentType')}
              >
                {t('documents.table.documentType')}
              </TableSortLabel>
            </TableCell>
            <TableCell
              sortDirection={sortColumn === 'date' ? sortDirection : false}
              sx={{ width: '25%' }}
            >
              <TableSortLabel
                active={sortColumn === 'date'}
                direction={sortColumn === 'date' ? sortDirection : 'asc'}
                onClick={() => onSort('date')}
              >
                {t('documents.table.createdAt')}
              </TableSortLabel>
            </TableCell>
            {onDelete && (
              <TableCell align="right" sx={{ width: '20%' }}>
                {t('documents.table.actions')}
              </TableCell>
            )}
          </TableRow>
        </TableHead>
        <TableBody>
          {documents.map(
            /**
             * Renders a desktop document row and its permitted actions.
             * @param document - The document to render
             * @returns A document table row
             */
            (document) => (
              <TableRow key={document.uuid}>
                <TableCell
                  component="th"
                  scope="row"
                  sx={{ overflowWrap: 'anywhere' }}
                >
                  {document.url ? (
                    <Link
                      aria-label={t('documents.openPreview', {
                        name: document.name,
                      })}
                      component="button"
                      onClick={
                        /**
                         * Opens the selected document in the preview.
                         * @returns Nothing
                         */
                        () => onPreview(document)
                      }
                      sx={{ font: 'inherit', textAlign: 'left' }}
                      type="button"
                    >
                      {document.name}
                    </Link>
                  ) : (
                    document.name
                  )}
                </TableCell>
                <TableCell>
                  {documentTypeLabels[document.documentType]}
                </TableCell>
                <TableCell>
                  <Stack
                    component="time"
                    dateTime={document.date}
                    spacing={0.25}
                  >
                    <Typography component="span" variant="body2">
                      {formatReadableDate(document.date)}
                    </Typography>
                    <Typography component="span" variant="caption">
                      {formatReadableTime(document.date)}
                    </Typography>
                  </Stack>
                </TableCell>
                {onDelete && (
                  <TableCell align="right">
                    <Button
                      aria-label={t('documents.delete', {
                        name: document.name,
                      })}
                      color="error"
                      onClick={
                        /**
                         * Requests deletion of the selected desktop document.
                         * @returns Nothing
                         */
                        () => onDelete(document)
                      }
                      variant="outlined"
                    >
                      {t('documents.deleteAction')}
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            ),
          )}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
