import { Box, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { type ReactElement, type ReactNode, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { visuallyHidden } from '../visuallyHidden';

/**
 * Displays label-value pairs with an accessible message for missing information.
 * @param props - The label-value entries and whether to use one column
 * @returns The description list
 */
export function SummaryFacts({
  entries,
  singleColumn,
}: {
  entries: [label: string, value: ReactNode, error?: string][];
  singleColumn?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const factsId = useId();
  return (
    <Box
      component="dl"
      sx={{
        m: 0,
        display: 'grid',
        gridTemplateColumns: {
          xs: 'minmax(0, 1fr)',
          sm: singleColumn ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))',
        },
        gap: 2,
      }}
    >
      {entries.map(([label, value, error], index) => (
        <Box
          aria-describedby={error ? `${factsId}-${index}-error` : undefined}
          aria-labelledby={error ? `${factsId}-${index}-label` : undefined}
          data-summary-error={error ? '' : undefined}
          key={label}
          role={error ? 'group' : undefined}
          sx={{
            border: 1,
            borderColor: error ? 'error.dark' : 'text.secondary',
            bgcolor: error
              ? (theme) => alpha(theme.palette.error.main, 0.07)
              : undefined,
            borderRadius: 1,
            px: 1.75,
            mt: 0.75,
            overflowWrap: 'anywhere',
          }}
          tabIndex={error ? -1 : undefined}
        >
          <Typography
            component="dt"
            id={`${factsId}-${index}-label`}
            sx={{
              mt: '-0.75em',
              px: 0.5,
              mx: -0.5,
              width: 'fit-content',
              maxWidth: '100%',
              bgcolor: 'background.paper',
              color: error ? 'error.dark' : 'text.secondary',
            }}
            variant="body2"
          >
            {label}
          </Typography>
          <Typography
            component="dd"
            sx={{ m: 0, py: 0.75, whiteSpace: 'pre-wrap' }}
          >
            {value ||
              (!error && (
                <>
                  <Box aria-hidden="true" component="span">
                    —
                  </Box>
                  <Box component="span" sx={visuallyHidden}>
                    {t('permit.summary.notProvided')}
                  </Box>
                </>
              ))}
            {error && (
              <Typography
                color="error.dark"
                component="span"
                id={`${factsId}-${index}-error`}
                sx={{ display: 'block' }}
                variant="body2"
              >
                {error}
              </Typography>
            )}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}

/**
 * Groups related summary details under an accessible heading.
 * @param props - The section title and its content
 * @returns The titled section
 */
export function SummarySection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}): ReactElement {
  const headingId = useId();
  return (
    <Box
      aria-labelledby={headingId}
      component="section"
      sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}
    >
      <Typography component="h3" id={headingId} variant="h6">
        {title}
      </Typography>
      {children}
    </Box>
  );
}
