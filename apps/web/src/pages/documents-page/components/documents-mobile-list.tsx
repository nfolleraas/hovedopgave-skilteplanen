import { Box, Button, Link, Paper, Stack, Typography } from '@mui/material';
import type { JSX } from 'react';
import { useTranslation } from 'react-i18next';
import {
  formatReadableDate,
  formatReadableTime,
} from '../../../utils/format-date.js';
import type { Document, DocumentType } from '../document.types.js';

type DocumentsMobileListProps = {
  documents: Document[];
  documentTypeLabels: Record<DocumentType, string>;
  titleId: string;
  onPreview: (document: Document) => void;
  /** Left out when the documents are only read. */
  onDelete?: (document: Document) => void;
  itemHeadingLevel: 'h3' | 'h4' | 'h5' | 'h6';
};

/**
 * Renders document cards and actions on narrow screens.
 * @param props - The sorted documents, labels, heading level, and action callbacks
 * @returns The responsive document list
 */
export default function DocumentsMobileList({
  documents,
  documentTypeLabels,
  titleId,
  itemHeadingLevel,
  onPreview,
  onDelete,
}: DocumentsMobileListProps): JSX.Element {
  const { t } = useTranslation();

  return (
    <Box
      aria-labelledby={titleId}
      component="ul"
      sx={{
        display: { xs: 'grid', md: 'none' },
        gap: 2,
        listStyle: 'none',
        m: 0,
        p: { xs: 2, sm: 3 },
        pt: 0,
      }}
    >
      {documents.map(
        /**
         * Renders a document card and its permitted actions.
         * @param document - The document to render
         * @returns A document card
         */
        (document) => (
          <Paper
            component="li"
            key={document.uuid}
            sx={{ minWidth: 0, p: 2 }}
            variant="outlined"
          >
            <Stack spacing={2}>
              <Typography
                component={itemHeadingLevel}
                sx={{ overflowWrap: 'anywhere' }}
                variant="subtitle1"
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
              </Typography>

              <Box
                component="dl"
                sx={{
                  display: 'grid',
                  gap: 1,
                  gridTemplateColumns: 'minmax(7rem, auto) minmax(0, 1fr)',
                  m: 0,
                }}
              >
                <Typography
                  component="dt"
                  sx={{ fontWeight: 600 }}
                  variant="body2"
                >
                  {t('documents.table.documentType')}
                </Typography>
                <Typography component="dd" sx={{ m: 0 }} variant="body2">
                  {documentTypeLabels[document.documentType]}
                </Typography>

                <Typography
                  component="dt"
                  sx={{ fontWeight: 600 }}
                  variant="body2"
                >
                  {t('documents.table.createdAt')}
                </Typography>
                <Box component="dd" sx={{ m: 0, minWidth: 0 }}>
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
                </Box>
              </Box>

              {onDelete && (
                <Button
                  aria-label={t('documents.delete', {
                    name: document.name,
                  })}
                  color="error"
                  onClick={
                    /**
                     * Requests deletion of the selected mobile document.
                     * @returns Nothing
                     */
                    () => onDelete(document)
                  }
                  sx={{ alignSelf: 'flex-end' }}
                  variant="outlined"
                >
                  {t('documents.deleteAction')}
                </Button>
              )}
            </Stack>
          </Paper>
        ),
      )}
    </Box>
  );
}
