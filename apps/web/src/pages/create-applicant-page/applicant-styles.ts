import {
  alpha,
  type CSSObject,
  type SxProps,
  type Theme,
} from '@mui/material/styles';

/**
 * Applies the applicant form's input focus colors from the shared palette.
 * @param theme - The active Material UI theme
 * @returns Scoped styles for the form container's outlined inputs
 */
export function applicantInputFocusStyles(theme: Theme): CSSObject {
  return {
    '& .MuiFormHelperText-root.Mui-error': {
      fontSize: '0.875rem',
      lineHeight: 1.6,
      marginInline: 0,
    },
    '& .MuiButtonBase-root:is(:focus-visible, .Mui-focusVisible)': {
      filter: 'brightness(0.8)',
    },
    '&& .MuiOutlinedInput-root': {
      '&:has(.MuiInputBase-input:focus-visible)': {
        backgroundColor: alpha(theme.palette.primary.main, 0.16),
      },
      '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
        borderWidth: 1,
      },
      '&.Mui-focused:not(.Mui-error) .MuiOutlinedInput-notchedOutline': {
        borderColor: alpha(theme.palette.common.black, 0.23),
      },
    },
  };
}

export const applicantFieldGridStyles = {
  display: 'grid',
  gap: '24px 16px',
  gridTemplateColumns: {
    xs: 'minmax(0, 1fr)',
    md: 'repeat(2, minmax(0, 1fr))',
  },
  columnGap: { md: '40px' },
} satisfies SxProps<Theme>;
