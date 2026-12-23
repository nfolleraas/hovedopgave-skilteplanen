import {
  Alert,
  Box,
  CircularProgress,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import { type JSX, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DeleteConfirmationDialog } from '../../../components/ui/dialogs/delete-confirmation-dialog.js';
import UrlPreviewDialog from '../../../components/ui/dialogs/url-preview-dialog.js';
import type { Document } from '../document.types.js';
import { useDocumentDeletion } from '../hooks/use-document-deletion.js';
import { useDocumentSorting } from '../hooks/use-document-sorting.js';
import type { DocumentsState } from '../hooks/use-documents.js';
import DocumentsDesktopTable from './documents-desktop-table.js';
import DocumentsMobileList from './documents-mobile-list.js';

type DocumentsTableProps = {
  /** Without removeDocument, the documents are only read and not deleted. */
  documentsState: Pick<
    DocumentsState,
    'documents' | 'error' | 'isLoading' | 'loadStatusMessage' | 'deleteDocument'
  > &
    Partial<Pick<DocumentsState, 'removeDocument'>>;
  readOnly?: boolean;
  headingLevel?: 'h2' | 'h3' | 'h4' | 'h5';
};

/**
 * Stands in for removeDocument when documents are only read, where no delete
 * action is shown.
 * @param uuid - The document that was deleted
 * @returns Never, because the call breaks the read-only contract
 */
function rejectReadOnlyRemoval(uuid: string): never {
  throw new Error(
    `Invariant violated: read-only document ${uuid} cannot be removed.`,
  );
}

/**
 * Renders document loading, empty, error, preview, and deletion states in responsive layouts.
 * @param props - The shared document state and required heading level
 * @returns The complete responsive document collection
 */
export default function DocumentsTable({
  documentsState,
  headingLevel = 'h2',
  readOnly = false,
}: DocumentsTableProps): JSX.Element {
  const { t } = useTranslation();
  const { documents, error, isLoading, loadStatusMessage, removeDocument } =
    documentsState;
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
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
  const {
    documentToDelete,
    isDeleting,
    deleteFailed,
    statusMessage,
    selectDocumentToDelete,
    dismissStatusMessage,
    closeDeleteDialog,
    deleteSelectedDocument,
  } = useDocumentDeletion(
    removeDocument ?? rejectReadOnlyRemoval,
    documentsState.deleteDocument,
  );
  const onDelete =
    readOnly || !removeDocument ? undefined : selectDocumentToDelete;
  const itemHeadingLevel = {
    h2: 'h3',
    h3: 'h4',
    h4: 'h5',
    h5: 'h6',
  }[headingLevel] as 'h3' | 'h4' | 'h5' | 'h6';

  useEffect(() => {
    if (statusMessage) titleRef.current?.focus();
  }, [statusMessage]);

  return (
    <Stack spacing={3}>
      {error && <Alert severity="error">{error}</Alert>}
      {statusMessage && (
        <Alert onClose={dismissStatusMessage} role="status" severity="success">
          {statusMessage}
        </Alert>
      )}
      {documentToDelete && (
        <DeleteConfirmationDialog
          error={deleteFailed ? t('documents.deleteError') : undefined}
          isDeleting={isDeleting}
          name={documentToDelete.name}
          onClose={closeDeleteDialog}
          onConfirm={deleteSelectedDocument}
          open
        />
      )}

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
          ref={titleRef}
          sx={{ px: { xs: 2, sm: 3 }, py: 2 }}
          tabIndex={-1}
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
              onDelete={onDelete}
              onPreview={setDocumentToPreview}
              titleId={titleId}
            />
            <DocumentsDesktopTable
              documents={sortedDocuments}
              documentTypeLabels={documentTypeLabels}
              onDelete={onDelete}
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
