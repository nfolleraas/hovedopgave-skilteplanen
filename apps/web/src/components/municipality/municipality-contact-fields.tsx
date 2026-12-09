import { TextField } from '@mui/material';
import type { ChangeEvent, ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import PhoneNumberField from './phone-number-field.js';

interface MunicipalityContactFieldsProps {
  disabled?: boolean;
  email: string;
  onEmailChange: (value: string) => void;
  onPhoneNumberChange: (value: string) => void;
  phoneNumber: string;
  emailCode?: 'invalidEmail' | 'emailInUse';
  phoneCode?: 'invalidPhoneNumber' | 'phoneNumberInUse';
}

/**
 * Renders the email and phone fields with the municipality contact errors.
 * @param props - The contact values, change handlers, and validation state
 * @returns The two municipality contact fields
 */
export default function MunicipalityContactFields({
  disabled,
  email,
  emailCode,
  onEmailChange,
  onPhoneNumberChange,
  phoneNumber,
  phoneCode,
}: MunicipalityContactFieldsProps): ReactElement {
  const { t } = useTranslation();
  const phoneError = phoneCode
    ? t(`municipality.update.${phoneCode}`)
    : undefined;
  const emailError = emailCode
    ? t(`municipality.update.${emailCode}`)
    : undefined;

  /**
   * Passes the current email input value to the form.
   * @param event - The email field change event
   * @returns Nothing
   */
  function handleEmailChange(
    event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ): void {
    onEmailChange(event.target.value);
  }

  return (
    <>
      <PhoneNumberField
        disabled={disabled}
        errorMessage={phoneError}
        onChange={onPhoneNumberChange}
        value={phoneNumber}
      />
      <TextField
        autoComplete="email"
        disabled={disabled}
        error={emailError !== undefined}
        fullWidth
        helperText={emailError}
        label={t('municipality.create.email')}
        name="email"
        onChange={handleEmailChange}
        required
        slotProps={{ htmlInput: { pattern: /[^@]+@[^@]+\.[^@]+/.source } }}
        type="email"
        value={email}
      />
    </>
  );
}
