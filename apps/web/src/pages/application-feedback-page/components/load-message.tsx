import { Alert, Box, Button, CircularProgress } from '@mui/material';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

interface LoadMessageProps {
  isLoading: boolean;
  /** Says what could not be loaded. */
  errorMessage: string;
  /** Left out when trying again cannot help. */
  onRetry?: () => void;
}

/**
 * Tells the caseworker that data is loading, or that it could not be loaded.
 * @param props - The load state, the error message, and the retry handler
 * @returns The status or error message
 */
export function LoadMessage({
  isLoading,
  errorMessage,
  onRetry,
}: LoadMessageProps): ReactElement {
  const { t } = useTranslation();

  if (isLoading) {
    return (
      <Box
        role="status"
        sx={{ alignItems: 'center', display: 'flex', gap: 2, py: 2 }}
      >
        <CircularProgress aria-hidden="true" size={24} />
        {t('applications.loading')}
      </Box>
    );
  }

  return (
    <Alert
      action={
        onRetry && (
          <Button color="inherit" onClick={onRetry} sx={{ minHeight: 44 }}>
            {t('applications.retry')}
          </Button>
        )
      }
      severity="error"
    >
      {errorMessage}
    </Alert>
  );
}
