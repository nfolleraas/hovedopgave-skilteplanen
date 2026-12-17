import { Box, Button, Divider, Stack, Typography } from '@mui/material';
import { type JSX, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import AddDocumentDialog from './components/add-document-dialog.js';
import DocumentDropZone from './components/document-drop-zone.js';
import DocumentsTable from './components/documents-table.js';
import type { DocumentsState } from './hooks/use-documents.js';

type DocumentsPageProps = {
  applicationId: string;
  documentsState: DocumentsState;
  listHeadingLevel?: 'h2' | 'h3';
};

/**
 * Renders sign-plan options and the application document list.
 * @param props - The application, document state and section heading level
 * @returns The documents page
 */
export default function DocumentsPage({
  applicationId,
  documentsState,
  listHeadingLevel = 'h2',
}: DocumentsPageProps): JSX.Element {
  const { t } = useTranslation();
  const uploadTitleId = useId();
  const createTitleId = useId();
  const [isAddDocumentDialogOpen, setIsAddDocumentDialogOpen] = useState(false);

  return (
    <Stack spacing={3}>
      <Typography color="text.secondary">
        {t('documents.description')}
      </Typography>

      <Box aria-labelledby={uploadTitleId} component="section">
        <Stack spacing={2}>
          <Box>
            <Typography
              component={listHeadingLevel}
              id={uploadTitleId}
              variant="h6"
            >
              {t('documents.uploadExistingSignplanTitle')}
            </Typography>
            <Typography color="text.secondary" variant="body2">
              {t('documents.uploadExistingSignplanDescription')}
            </Typography>
          </Box>

          <DocumentDropZone
            applicationId={applicationId}
            documentType="SignPlan"
            draftMode={documentsState.draftMode}
            onDocumentsUploaded={documentsState.addDocuments}
            onUploadStateChange={documentsState.onUploadStateChange}
          />
        </Stack>
      </Box>

      <Box aria-labelledby={createTitleId} component="section">
        <Stack spacing={2}>
          <Box>
            <Typography
              component={listHeadingLevel}
              id={createTitleId}
              variant="h6"
            >
              {t('documents.createSignplanTitle')}
            </Typography>
            <Typography color="text.secondary" variant="body2">
              {t('documents.createSignplanDescription')}
            </Typography>
          </Box>

          <Button
            disabled
            sx={{
              alignSelf: { xs: 'stretch', sm: 'flex-start' },
              width: { xs: '100%', sm: 'auto' },
            }}
            variant="contained"
          >
            {t('signPlan.createSignPlan')}
          </Button>
        </Stack>
      </Box>

      <Divider />

      <Stack spacing={2}>
        <Typography component={listHeadingLevel} variant="h6">
          {t('documents.supportingDocuments')}
        </Typography>
        <Button
          fullWidth
          onClick={() => setIsAddDocumentDialogOpen(true)}
          variant="outlined"
        >
          {t('documents.addDocument')}
        </Button>
      </Stack>

      <AddDocumentDialog
        applicationId={applicationId}
        draftMode={documentsState.draftMode}
        onClose={() => setIsAddDocumentDialogOpen(false)}
        onDocumentsUploaded={documentsState.addDocuments}
        onUploadStateChange={documentsState.onUploadStateChange}
        open={isAddSignplanDialogOpen}
      />

      <Divider />

      <DocumentsTable
        documentsState={documentsState}
        headingLevel={listHeadingLevel}
      />
    </Stack>
  );
}
