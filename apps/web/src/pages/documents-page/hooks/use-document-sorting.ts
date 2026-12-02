import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Document, DocumentType } from '../document.types.js';

export type SortColumn = 'name' | 'documentType' | 'date';
export type SortDirection = 'asc' | 'desc';

type DocumentSorting = {
  documentTypeLabels: Record<DocumentType, string>;
  sortedDocuments: Document[];
  sortColumn: SortColumn;
  sortDirection: SortDirection;
  handleSort: (column: SortColumn) => void;
};

/**
 * Sorts documents using localized names and document type labels.
 * @param documents - The documents to sort without modifying the collection
 * @returns The sorted documents, translated labels, and sorting controls
 */
export function useDocumentSorting(documents: Document[]): DocumentSorting {
  const { i18n, t } = useTranslation();
  const [sortColumn, setSortColumn] = useState<SortColumn>('date');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');

  const documentTypeLabels = useMemo<Record<DocumentType, string>>(
    () => ({
      Other: t('documents.documentTypes.other'),
      SignPlan: t('documents.documentTypes.signPlan'),
    }),
    [t],
  );

  const sortedDocuments = useMemo(() => {
    const collator = new Intl.Collator(i18n.resolvedLanguage, {
      numeric: true,
      sensitivity: 'base',
    });

    return [...documents].sort((first, second) => {
      let comparison: number;

      if (sortColumn === 'date') {
        comparison = Date.parse(first.date) - Date.parse(second.date);
      } else if (sortColumn === 'documentType') {
        comparison = collator.compare(
          documentTypeLabels[first.documentType],
          documentTypeLabels[second.documentType],
        );
      } else {
        comparison = collator.compare(first.name, second.name);
      }

      if (comparison === 0) {
        comparison = collator.compare(first.uuid, second.uuid);
      }

      return sortDirection === 'asc' ? comparison : -comparison;
    });
  }, [
    documents,
    documentTypeLabels,
    i18n.resolvedLanguage,
    sortColumn,
    sortDirection,
  ]);

  /**
   * Selects a sort column or reverses the active column's direction.
   * @param column - The document field to sort by
   * @returns Nothing
   */
  const handleSort = (column: SortColumn): void => {
    if (column === sortColumn) {
      setSortDirection((currentDirection) =>
        currentDirection === 'asc' ? 'desc' : 'asc',
      );
      return;
    }

    setSortColumn(column);
    setSortDirection('asc');
  };

  return {
    documentTypeLabels,
    sortedDocuments,
    sortColumn,
    sortDirection,
    handleSort,
  };
}
