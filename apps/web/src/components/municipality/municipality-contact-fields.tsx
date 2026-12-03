import { TextField } from '@mui/material';
import type { ChangeEvent, ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  MunicipalityRequestError,
  MunicipalityValidationError,
} from '../../api/municipalities.api.js';
import PhoneNumberField from './phone-number-field.js';

interface MunicipalityContactFieldsProps {
  disabled?: boolean;
  email: string;
  onEmailChange: (value: string) => void;
  onPhoneNumberChange: (value: string) => void;
  phoneNumber: string;
  validationCode?:
    | MunicipalityRequestError['code']
    | MunicipalityValidationError['code'];
}

/**
 * Renders the email and phone fields with the municipality contact errors.
 * @param props - The contact values, change handlers, and validation state
 * @returns The two municipality contact fields
 */
export default function MunicipalityContactFields({
  disabled,
  email,
  onEmailChange,
  onPhoneNumberChange,
  phoneNumber,
  validationCode,
}: MunicipalityContactFieldsProps): ReactElement {
  const { t } = useTranslation();
  const phoneError =
    validationCode === 'invalidPhoneNumber' ||
    validationCode === 'phoneNumberInUse'
      ? t(`municipality.update.${validationCode}`)
      : undefined;
  const emailError =
    validationCode === 'invalidEmail' || validationCode === 'emailInUse'
      ? t(`municipality.update.${validationCode}`)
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
        error={phoneError !== undefined}
        helperText={phoneError}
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
