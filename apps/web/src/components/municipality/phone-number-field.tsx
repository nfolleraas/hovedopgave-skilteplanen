import { TextField } from '@mui/material';
import type { ChangeEvent, ReactElement } from 'react';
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

  /**
   * Passes the edited phone number to the form.
   * @param event - The phone input change event
   * @returns Nothing
   */
  function handleChange(event: ChangeEvent<HTMLInputElement>): void {
    onChange(event.target.value);
  }

  return (
    <TextField
      autoComplete="tel-national"
      disabled={disabled}
      error={Boolean(errorMessage)}
      fullWidth
      helperText={errorMessage}
      label={t('municipality.update.phoneNumber')}
      onChange={handleChange}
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
