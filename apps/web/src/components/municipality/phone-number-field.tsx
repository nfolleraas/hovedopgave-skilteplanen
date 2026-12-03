import { TextField } from '@mui/material';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

interface PhoneNumberFieldProps {
  disabled?: boolean;
  errorMessage?: string;
  onChange: (value: string) => void;
  value: string;
}

/**
 * Renders the municipality phone field with its associated validation message.
 * @param props - The field state and change handler
 * @returns The phone input
 */
export default function PhoneNumberField({
  disabled,
  errorMessage,
  onChange,
  value,
}: PhoneNumberFieldProps): ReactElement {
  const { t } = useTranslation();

  return (
    <TextField
      autoComplete="tel-national"
      disabled={disabled}
      error={Boolean(errorMessage)}
      fullWidth
      helperText={errorMessage}
      label={t('municipality.update.phoneNumber')}
      onChange={(event) => onChange(event.target.value)}
      required
      slotProps={{
        htmlInput: {
          inputMode: 'numeric',
          maxLength: 8,
          pattern: '[0-9]{8}',
        },
      }}
      type="tel"
      value={value}
    />
  );
}
