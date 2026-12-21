import CloseIcon from '@mui/icons-material/Close';
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  useMediaQuery,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { type JSX, useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { Document } from '../document.types.js';
import DocumentDropZone from './document-drop-zone.js';

type AddDocumentDialogProps = {
  applicationId: string;
  draftMode?: boolean;
  onClose: () => void;
  onDocumentsUploaded: (documents: Document[]) => void;
  onUploadStateChange?: (uploading: boolean) => void;
  open: boolean;
};

/**
 * Lets users upload supporting documents.
 * @param props - The dialog state, upload mode, and document callbacks
 * @returns The document upload dialog
 */
export default function AddDocumentDialog({
  applicationId,
  draftMode,
  onClose,
  onDocumentsUploaded,
  onUploadStateChange,
  open,
}: AddDocumentDialogProps): JSX.Element {
  const { t } = useTranslation();
  const theme = useTheme();
  const titleId = useId();
  const isSmallScreen = useMediaQuery(theme.breakpoints.down('sm'));

  return (
    <Dialog
      aria-labelledby={titleId}
      fullScreen={isSmallScreen}
      fullWidth
      maxWidth="sm"
      onClose={onClose}
      open={open}
    >
      <DialogTitle id={titleId} sx={{ pr: 7 }}>
        {t('documents.addDocument')}
      </DialogTitle>
      <IconButton
        aria-label={t('documents.closeAddDocument')}
        onClick={onClose}
        sx={{ position: 'absolute', right: 8, top: 8 }}
      >
        <CloseIcon />
      </IconButton>
      <DialogContent>
        <DocumentDropZone
          applicationId={applicationId}
          documentType="Other"
          draftMode={draftMode}
          onDocumentsUploaded={onDocumentsUploaded}
          onUploadStateChange={onUploadStateChange}
        />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} variant="contained">
          {t('documents.done')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
