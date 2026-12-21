import SearchIcon from '@mui/icons-material/Search';
import { IconButton, InputAdornment, TextField } from '@mui/material';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

interface CvrLookupProps {
  value: string;
  disabled?: boolean;
  loading: boolean;
  error?: string;
  onChange: (value: string) => void;
  onConfirm: () => void;
}

/**
 * Renders a CVR input with icon and Enter-key lookup when its
 * eight-digit value is valid and lookup is available.
 * @param props - CVR value, lookup state, and change and confirmation
 *   callbacks
 * @returns The CVR input
 */
export function CvrLookup({
  value,
  disabled,
  loading,
  error,
  onChange,
  onConfirm,
}: CvrLookupProps): ReactElement {
  const { t } = useTranslation();
  const canConfirm = !disabled && !loading && /^\d{8}$/.test(value.trim());

  return (
    <TextField
      autoComplete="off"
      disabled={disabled}
      error={Boolean(error)}
      fullWidth
      helperText={error ?? t('actors.cvrLookupHint')}
      label={t('actors.cvrNumber')}
      name="cvrNumber"
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
          event.preventDefault();
          if (canConfirm) onConfirm();
        }
      }}
      required
      size="small"
      slotProps={{
        htmlInput: { inputMode: 'numeric', maxLength: 8 },
        input: {
          endAdornment: (
            <InputAdornment position="end">
              <IconButton
                aria-label={t('actors.cvrLookupSearch')}
                disabled={!canConfirm}
                edge="end"
                onClick={onConfirm}
                size="small"
                type="button"
              >
                <SearchIcon fontSize="small" />
              </IconButton>
            </InputAdornment>
          ),
        },
      }}
      value={value}
    />
  );
}
