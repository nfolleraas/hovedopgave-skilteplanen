import { alpha, type CSSObject, type Theme } from '@mui/material/styles';

/**
 * Applies the applicant form's input focus colors from the shared palette.
 * @param theme - The active Material UI theme
 * @returns Scoped styles for the form container's outlined inputs
 */
export function applicantInputFocusStyles(theme: Theme): CSSObject {
  return {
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
