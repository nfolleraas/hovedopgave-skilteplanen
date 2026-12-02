import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { deleteDocument } from '../../../api/documents.api.js';
import { reportError } from '../../../lib/report-error.js';
import type { Document } from '../document.types.js';
import type { DocumentsState } from './use-documents.js';

type DocumentDeletion = {
  documentToDelete: Document | null;
  isDeleting: boolean;
  deleteFailed: boolean;
  statusMessage: string | null;
  selectDocumentToDelete: (document: Document) => void;
  dismissStatusMessage: () => void;
  closeDeleteDialog: () => void;
  deleteSelectedDocument: () => Promise<void>;
};

/**
 * Manages document deletion confirmation, progress, and feedback.
 * @param removeDocument - The callback that removes a successfully deleted document
 * @param deleteRequest - Optional draft-aware deletion strategy
 * @returns The deletion state and confirmation handlers
 */
export function useDocumentDeletion(
  removeDocument: DocumentsState['removeDocument'],
  deleteRequest?: typeof deleteDocument,
): DocumentDeletion {
  const { t } = useTranslation();
  const [documentToDelete, setDocumentToDelete] = useState<Document | null>(
    null,
  );
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  /**
   * Selects a document for confirmation and clears previous success feedback.
   * @param document - The document to delete after confirmation
   * @returns Nothing
   */
  function selectDocumentToDelete(document: Document): void {
    setStatusMessage(null);
    setDocumentToDelete(document);
  }

  /**
   * Dismisses the successful deletion message.
   * @returns Nothing
   */
  function dismissStatusMessage(): void {
    setStatusMessage(null);
  }

  /**
   * Closes the document deletion dialog when no deletion is in progress.
   * @returns Nothing
   */
  function closeDeleteDialog(): void {
    if (isDeleting) return;
    setDocumentToDelete(null);
    setDeleteFailed(false);
  }

  /**
   * Deletes the selected document and updates the local document collection.
   * @returns A promise that resolves after the deletion attempt completes
   */
  async function deleteSelectedDocument(): Promise<void> {
    if (!documentToDelete || isDeleting) return;

    setIsDeleting(true);
    setDeleteFailed(false);

    try {
      await (deleteRequest ?? deleteDocument)(documentToDelete.uuid);
      removeDocument(documentToDelete.uuid);
      setStatusMessage(
        t('documents.deleteSuccess', { name: documentToDelete.name }),
      );
      setDocumentToDelete(null);
    } catch (error: unknown) {
      reportError('Deleting document failed', error);
      setDeleteFailed(true);
    } finally {
      setIsDeleting(false);
    }
  }

  return {
    documentToDelete,
    isDeleting,
    deleteFailed,
    statusMessage,
    selectDocumentToDelete,
    dismissStatusMessage,
    closeDeleteDialog,
    deleteSelectedDocument,
  };
}
