import { Box, MenuItem, TextField } from '@mui/material';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  availabilityLabelKeys,
  availabilityOptions,
  contactPersonFieldLabelKeys,
} from '../../../../features/contact-persons/contact-person-labels.js';
import {
  type ContactPersonFieldErrors,
  type ContactPersonFieldSet,
  normalizeEmailInput,
  normalizePhoneInput,
} from '../../../../features/contact-persons/contact-person-validation.js';
import type {
  ContactPersonFormField,
  ContactPersonFormValues,
} from '../../../../types/contact-person.types.js';
import { labelAboveSlots } from '../../../areas-page/form-field-helpers.js';
import { contactFieldId } from './contact-step-ids.js';

// Same limits as the API's create-contact-person.dto.ts.
const maxNameLength = 200;
const maxEmailLength = 254;

/** Cleans up typed or pasted input before it is stored in the draft. */
const normalizers: Partial<
  Record<ContactPersonFormField, (value: string) => string>
> = {
  phoneNumber: normalizePhoneInput,
  email: normalizeEmailInput,
};

interface ContactFormProps {
  values: ContactPersonFormValues;
  /** Every current error, whether it is shown yet or not. */
  errors: ContactPersonFieldErrors;
  /** True after the user tried to save, so every error is shown. */
  showAllErrors: boolean;
  /** True for a new contact person, which validates format errors on blur. */
  showLiveErrors: boolean;
  fieldSet: ContactPersonFieldSet;
  disabled: boolean;
  onChange: (field: ContactPersonFormField, value: string) => void;
}

/**
 * Renders the contact person fields.
 * @param props - The values, validation state and field actions
 * @returns The contact person form fields
 */
export function ContactForm({
  values,
  errors,
  showAllErrors,
  showLiveErrors,
  fieldSet,
  disabled,
  onChange,
}: ContactFormProps) {
  const { t } = useTranslation();
  // New contact forms show format errors after a field is left and update
  // while typing. A missing value only shows when the user tries to save.
  const [leftFields, setLeftFields] = useState<Set<ContactPersonFormField>>(
    () => new Set(),
  );

  /**
   * Gets the validation error currently visible for a field.
   * @param field - The field whose error should be shown
   * @returns The visible error, or undefined when it is hidden
   */
  function shownError(field: ContactPersonFormField) {
    const error = errors[field];
    if (!error || showAllErrors) return error;
    if (!showLiveErrors) return undefined;
    return leftFields.has(field) && error !== 'required' ? error : undefined;
  }

  /**
   * Builds the props shared by all contact person fields.
   * @param field - The field to configure
   * @param htmlInput - Optional native input attributes
   * @returns The MUI TextField props
   */
  function fieldProps(
    field: ContactPersonFormField,
    htmlInput?: Record<string, unknown>,
  ) {
    const error = shownError(field);
    const normalize = normalizers[field];
    return {
      id: contactFieldId(field),
      label: t(contactPersonFieldLabelKeys[field]),
      value: values[field],
      onChange: (event: { target: { value: string } }) =>
        onChange(
          field,
          normalize ? normalize(event.target.value) : event.target.value,
        ),
      onBlur: () =>
        setLeftFields((current) =>
          current.has(field) ? current : new Set(current).add(field),
        ),
      error: Boolean(error),
      helperText: error ? t(`contacts.errors.${field}.${error}`) : undefined,
      required: true,
      disabled,
      fullWidth: true,
      slotProps: { ...labelAboveSlots, htmlInput },
    };
  }

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <TextField
        {...fieldProps('name', {
          autoComplete: 'name',
          maxLength: maxNameLength,
        })}
      />
      {/* Availability and phone number share a row, as in the wireframe.
          Road use applications always use Day (UC-031 A1, UC-033 A1), so
          they have no availability field and the phone number gets the row. */}
      <Box
        sx={{
          display: 'grid',
          gap: 2,
          gridTemplateColumns: {
            xs: '1fr',
            sm: fieldSet.availability ? 'repeat(2, minmax(0, 1fr))' : '1fr',
          },
        }}
      >
        {fieldSet.availability && (
          <TextField {...fieldProps('availability')} select>
            {availabilityOptions.map((value) => (
              <MenuItem key={value} value={value}>
                {t(availabilityLabelKeys[value])}
              </MenuItem>
            ))}
          </TextField>
        )}
        {/* No maxLength: a pasted "+45 22 33 44 55" must reach the
            normalizer whole. The normalizer cuts it to 8 digits. */}
        <TextField
          {...fieldProps('phoneNumber', {
            autoComplete: 'tel-national',
            inputMode: 'numeric',
          })}
          type="tel"
        />
      </Box>
      <TextField
        {...fieldProps('email', {
          autoComplete: 'email',
          inputMode: 'email',
          maxLength: maxEmailLength,
        })}
        type="email"
      />
    </Box>
  );
}
