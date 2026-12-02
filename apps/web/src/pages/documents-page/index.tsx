import { Box, Button, Stack, Typography } from '@mui/material';
import { type JSX, useState } from 'react';
import { useTranslation } from 'react-i18next';
import AddSignplanDialog from './components/add-signplan-dialog.js';
import DocumentDropZone from './components/document-drop-zone.js';
import DocumentsTable from './components/documents-table.js';
import type { DocumentsState } from './hooks/use-documents.js';

type DocumentsPageProps = {
  applicationId: string;
  documentsState: DocumentsState;
  listHeadingLevel?: 'h2' | 'h3';
};

/**
 * Renders document uploads and the application-scoped document table.
 * @param props - The component properties
 * @returns The operation result
 */
export default function DocumentsPage({
  applicationId,
  documentsState,
  listHeadingLevel = 'h2',
}: DocumentsPageProps): JSX.Element {
  const { t } = useTranslation();
  const [isAddSignplanDialogOpen, setIsAddSignplanDialogOpen] = useState(false);

  return (
    <Stack spacing={3}>
      <Typography color="text.secondary">
        {t('documents.description')}
      </Typography>

      <Stack direction={'column'} spacing={4} sx={{ alignItems: 'stretch' }}>
        <DocumentDropZone
          applicationId={applicationId}
          documentType="Other"
          draftMode={documentsState.draftMode}
          onDocumentsUploaded={documentsState.addDocuments}
          onUploadStateChange={documentsState.onUploadStateChange}
        />
        <Box
          sx={{
            alignItems: 'center',
            display: 'flex',
            flex: 1,
          }}
        >
          <Button
            fullWidth
            onClick={() => setIsAddSignplanDialogOpen(true)}
            variant="outlined"
          >
            {t('documents.addSignplan')}
          </Button>
        </Box>
      </Stack>

      <AddSignplanDialog
        applicationId={applicationId}
        draftMode={documentsState.draftMode}
        onClose={() => setIsAddSignplanDialogOpen(false)}
        onDocumentsUploaded={documentsState.addDocuments}
        onUploadStateChange={documentsState.onUploadStateChange}
        open={isAddSignplanDialogOpen}
      />

      <DocumentsTable
        documentsState={documentsState}
        headingLevel={listHeadingLevel}
      />
    </Stack>
  );
}
