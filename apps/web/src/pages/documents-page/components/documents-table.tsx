import {
  Alert,
  Box,
  CircularProgress,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import { type JSX, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import UrlPreviewDialog from '../../../components/ui/dialogs/url-preview-dialog.js';
import type { Document } from '../document.types.js';
import { useDocumentSorting } from '../hooks/use-document-sorting.js';
import type { DocumentsState } from '../hooks/use-documents.js';
import DocumentsDesktopTable from './documents-desktop-table.js';
import DocumentsMobileList from './documents-mobile-list.js';

type DocumentsTableProps = {
  documentsState: Pick<
    DocumentsState,
    'documents' | 'error' | 'isLoading' | 'loadStatusMessage'
  >;
  headingLevel?: 'h2' | 'h3' | 'h4' | 'h5';
};

/**
 * Renders document loading, empty, error, preview, and deletion states in responsive layouts.
 * @param props - The shared document state and required heading level
 * @returns The complete responsive document collection
 */
export default function DocumentsTable({
  documentsState,
  headingLevel = 'h2',
}: DocumentsTableProps): JSX.Element {
  const { t } = useTranslation();
  const { documents, error, isLoading, loadStatusMessage } = documentsState;
  const titleId = useId();
  const [documentToPreview, setDocumentToPreview] = useState<Document | null>(
    null,
  );
  const {
    documentTypeLabels,
    sortedDocuments,
    sortColumn,
    sortDirection,
    handleSort,
  } = useDocumentSorting(documents);
  const itemHeadingLevel = {
    h2: 'h3',
    h3: 'h4',
    h4: 'h5',
    h5: 'h6',
  }[headingLevel] as 'h3' | 'h4' | 'h5' | 'h6';

  return (
    <Stack spacing={3}>
      {error && <Alert severity="error">{error}</Alert>}

      <Paper
        aria-busy={isLoading}
        aria-labelledby={titleId}
        component="section"
        elevation={1}
        sx={{ overflow: 'hidden' }}
      >
        <Typography
          component={headingLevel}
          id={titleId}
          sx={{ px: { xs: 2, sm: 3 }, py: 2 }}
          variant="h6"
        >
          {t('documents.listTitle')}
        </Typography>
        <Box
          aria-live="polite"
          role="status"
          sx={{
            border: 0,
            clip: 'rect(0 0 0 0)',
            height: '1px',
            m: '-1px',
            overflow: 'hidden',
            p: 0,
            position: 'absolute',
            whiteSpace: 'nowrap',
            width: '1px',
          }}
        >
          {loadStatusMessage}
        </Box>
        {isLoading ? (
          <Box
            sx={{
              alignItems: 'center',
              display: 'flex',
              flexDirection: 'column',
              gap: 2,
              p: 4,
            }}
          >
            <CircularProgress aria-hidden="true" />
            <Typography>{t('documents.loading')}</Typography>
          </Box>
        ) : documents.length === 0 ? (
          <Typography
            color="text.secondary"
            sx={{ px: { xs: 2, sm: 3 }, pb: 3 }}
          >
            {t('documents.empty')}
          </Typography>
        ) : (
          <>
            <DocumentsMobileList
              documents={sortedDocuments}
              documentTypeLabels={documentTypeLabels}
              itemHeadingLevel={itemHeadingLevel}
              onPreview={setDocumentToPreview}
              titleId={titleId}
            />
            <DocumentsDesktopTable
              documents={sortedDocuments}
              documentTypeLabels={documentTypeLabels}
              onPreview={setDocumentToPreview}
              onSort={handleSort}
              sortColumn={sortColumn}
              sortDirection={sortDirection}
              titleId={titleId}
            />
            {documentToPreview && (
              <UrlPreviewDialog
                onClose={() => setDocumentToPreview(null)}
                title={t('documents.previewTitle', {
                  name: documentToPreview.name,
                })}
                url={documentToPreview.url}
              />
            )}
          </>
        )}
      </Paper>
    </Stack>
  );
}
