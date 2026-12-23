import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getDocuments } from '../../../api/documents.api.js';
import { usePendingRead } from '../../../hooks/use-pending-read.js';
import type { Document } from '../document.types.js';

export type DocumentsState = {
  draftMode?: boolean;
  isUploading?: boolean;
  deleteDocument?: (uuid: string) => Promise<void>;
  onUploadStateChange?: (uploading: boolean) => void;
  addDocuments: (uploadedDocuments: Document[]) => void;
  documents: Document[];
  error: string | null;
  isLoading: boolean;
  loadStatusMessage: string;
  removeDocument: (uuid: string) => void;
};

type ApplicationDocumentsState = Omit<
  DocumentsState,
  'addDocuments' | 'removeDocument'
> & {
  applicationId: string;
};

/**
 * Handles the empty documents state operation.
 * @param applicationId - The application id
 * @returns The operation result
 */
function emptyDocumentsState(applicationId: string): ApplicationDocumentsState {
  return {
    applicationId,
    documents: [],
    error: null,
    isLoading: true,
    loadStatusMessage: '',
  };
}

/**
 * Loads documents and manages local additions and removals.
 * @param applicationId - The application whose documents should be loaded
 * @param enabled - Whether to load persisted documents
 * @returns The document collection, status, and update callbacks
 */
export function useDocuments(
  applicationId: string,
  enabled = true,
): DocumentsState {
  const { t } = useTranslation();
  const loadDocuments = usePendingRead(getDocuments);
  const [state, setState] = useState<ApplicationDocumentsState>(() =>
    emptyDocumentsState(applicationId),
  );
  const currentState =
    state.applicationId === applicationId
      ? state
      : emptyDocumentsState(applicationId);

  useEffect(
    /**
     * Loads persisted documents only when they are needed by the form.
     * @returns Cleanup that ignores obsolete document results, or nothing when disabled
     */
    () => {
      if (!enabled) return;
      let isMounted = true;
      setState(emptyDocumentsState(applicationId));

      loadDocuments(applicationId)
        .then(
          /**
           * Stores the loaded documents if the view is still active.
           * @param loadedDocuments - The persisted documents
           * @returns Nothing
           */
          (loadedDocuments) => {
            if (isMounted) {
              setState({
                applicationId,
                documents: loadedDocuments,
                error: null,
                isLoading: false,
                loadStatusMessage: t('documents.loadSuccess', {
                  count: loadedDocuments.length,
                }),
              });
            }
          },
        )
        .catch(
          /**
           * Reports a document-loading failure if the view is still active.
           * @returns Nothing
           */
          () => {
            if (isMounted) {
              setState({
                ...emptyDocumentsState(applicationId),
                error: t('documents.loadError'),
                isLoading: false,
              });
            }
          },
        );

      /**
       * Prevents an obsolete document request from updating the view.
       * @returns Nothing
       */
      return () => {
        isMounted = false;
      };
    },
    [applicationId, enabled, loadDocuments, t],
  );

  /**
   * Appends newly uploaded documents to the local collection.
   * @param uploadedDocuments - The documents to append
   */
  const addDocuments = useCallback(
    (uploadedDocuments: Document[]) => {
      setState((current) => ({
        ...(current.applicationId === applicationId
          ? current
          : emptyDocumentsState(applicationId)),
        documents: [
          ...(current.applicationId === applicationId ? current.documents : []),
          ...uploadedDocuments,
        ],
        isLoading: false,
      }));
    },
    [applicationId],
  );

  /**
   * Removes a document from the local collection.
   * @param uuid - The identifier of the document to remove
   */
  const removeDocument = useCallback(
    (uuid: string) => {
      setState((current) => ({
        ...(current.applicationId === applicationId
          ? current
          : emptyDocumentsState(applicationId)),
        documents:
          current.applicationId === applicationId
            ? current.documents.filter((document) => document.uuid !== uuid)
            : [],
        isLoading: false,
      }));
    },
    [applicationId],
  );

  return {
    addDocuments,
    documents: currentState.documents,
    error: currentState.error,
    isLoading: currentState.isLoading,
    loadStatusMessage: currentState.loadStatusMessage,
    removeDocument,
  };
}
