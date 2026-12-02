import { useState } from 'react';
import type { Document } from '../document.types';
import type { DocumentsState } from './use-documents';

/**
 * Keeps completed upload references in the frontend application draft.
 * @param initial - References restored from the saved snapshot
 * @returns Local state compatible with the existing document UI
 */
export function useDraftDocuments(initial: Document[] = []): DocumentsState {
  const [documents, setDocuments] = useState(initial);
  const [uploadCount, setUploadCount] = useState(0);

  /**
   * Adds completed uploads without losing earlier batches.
   * @param uploaded - Completed upload references
   * @returns Nothing after adding the references
   */
  function addDocuments(uploaded: Document[]): void {
    setDocuments((current) => [...current, ...uploaded]);
  }

  /**
   * Removes a reference locally while retaining storage for saved drafts and retries.
   * @param uuid - The reference to remove
   * @returns Nothing after removal
   */
  function removeDocument(uuid: string): void {
    setDocuments((current) =>
      current.filter((document) => document.uuid !== uuid),
    );
  }

  /**
   * Defers storage deletion until the saved snapshot is updated and retention expires.
   * @param _uuid - _uuid
   * @returns A resolved promise; the existing dialog applies local removal
   */
  async function deleteDocument(_uuid: string): Promise<void> {}

  /**
   * Tracks concurrent upload batches across document steps and dialogs.
   * @param uploading - Whether a batch has started or finished
   * @returns Nothing after updating pending work
   */
  function onUploadStateChange(uploading: boolean): void {
    setUploadCount((count) => count + (uploading ? 1 : -1));
  }

  return {
    documents,
    addDocuments,
    removeDocument,
    isLoading: false,
    error: null,
    loadStatusMessage: '',
    draftMode: true,
    deleteDocument,
    onUploadStateChange,
    isUploading: uploadCount > 0,
  };
}
