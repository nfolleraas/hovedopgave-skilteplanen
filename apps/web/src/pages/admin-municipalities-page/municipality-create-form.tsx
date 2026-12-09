import { Alert, Box, Button, MenuItem, Stack, TextField } from '@mui/material';
import type { TFunction } from 'i18next';
import type { ChangeEvent, FormEvent, ReactElement } from 'react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { VerifiedAddress } from '../../api/addresses.api.js';
import {
  createMunicipality,
  MunicipalityRequestError,
  MunicipalityValidationError,
} from '../../api/municipalities.api.js';
import MunicipalityContactFields from '../../components/municipality/municipality-contact-fields.js';
import { AddressSearch } from '../../components/ui/address-search/address-search.js';
import type {
  CreateMunicipality,
  Municipality,
} from '../../types/municipality.types.js';

const initialValues: CreateMunicipality = {
  name: '',
  region: '',
  phoneNumber: '',
  email: '',
  address: {
    street: '',
    houseNumber: '',
    postalCode: '',
    city: '',
  },
};

/**
 * Collects field errors from the draft and the browser’s input validation.
 * @param form - The current municipality draft
 * @param fields - The submitted form controls
 * @returns The validation codes and whether a complete address was chosen
 */
function validateDraft(
  form: CreateMunicipality,
  fields: HTMLFormControlsCollection,
): { codes: MunicipalityValidationError['code'][]; missingAddress: boolean } {
  const name = fields.namedItem('name');
  const email = fields.namedItem('email');
  const codes: MunicipalityValidationError['code'][] = [];
  if (name instanceof HTMLInputElement && !name.validity.valid) {
    codes.push('invalidName');
  }
  if (!form.region) codes.push('invalidRegion');
  if (!/^[0-9]{8}$/.test(form.phoneNumber)) {
    codes.push('invalidPhoneNumber');
  }
  if (email instanceof HTMLInputElement && !email.validity.valid) {
    codes.push('invalidEmail');
  }

  const missingAddress =
    !form.address.street ||
    !form.address.houseNumber ||
    !form.address.postalCode ||
    !form.address.city;
  return { codes, missingAddress };
}

/**
 * Selects the message for a missing, invalid or unavailable address.
 * @param validation - The active field error codes
 * @param addressError - Whether the address is incomplete
 * @param t - The translation function for the current locale
 * @returns The address field message when the field has an error
 */
function getAddressError(
  validation: MunicipalityValidationError['code'][],
  addressError: boolean,
  t: TFunction,
): string | undefined {
  if (addressError || validation.includes('invalidAddress')) {
    return t('municipality.create.addressError');
  }
  if (validation.includes('addressInUse'))
    return t('municipality.update.addressInUse');
  if (validation.includes('invalidPostalCode'))
    return t('municipality.update.invalidPostalCode');
  return undefined;
}

/**
 * Renders and validates the municipality creation form.
 * @param props - Whether to focus the name and the callback that receives the saved municipality
 * @returns The municipality creation form
 */
export default function MunicipalityCreateForm({
  focusName,
  onCreated,
}: {
  focusName: boolean;
  onCreated: (municipality: Municipality) => void;
}): ReactElement {
  const { t } = useTranslation();

  const [form, setForm] = useState<CreateMunicipality>(initialValues);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<
    MunicipalityRequestError['code'] | 'unknown'
  >();
  const [validation, setValidation] = useState<
    MunicipalityValidationError['code'][]
  >([]);
  const [addressError, setAddressError] = useState(false);
  const [addressKey, setAddressKey] = useState(0);

  /**
   * Updates the selected form field while keeping the other draft values.
   * @param field - The field to update
   * @param value - The new field value
   * @returns Nothing
   */
  function updateField<Field extends keyof CreateMunicipality>(
    field: Field,
    value: CreateMunicipality[Field],
  ): void {
    setForm(
      /**
       * Merges the updated field into the latest draft.
       * @param previous - The current draft values
       * @returns The updated draft
       */
      (previous) => ({ ...previous, [field]: value }),
    );
  }

  /**
   * Updates the municipality name in the draft.
   * @param value - The new name
   * @returns Nothing
   */
  function handleNameChange(value: string): void {
    updateField('name', value);
  }

  /**
   * Updates the region in the draft.
   * @param value - The selected region
   * @returns Nothing
   */
  function handleRegionChange(value: string): void {
    updateField('region', value);
  }

  /**
   * Updates the email address in the draft.
   * @param value - The new email address
   * @returns Nothing
   */
  function handleEmailChange(value: string): void {
    updateField('email', value);
  }

  /**
   * Updates the phone number in the draft.
   * @param value - The new phone number
   * @returns Nothing
   */
  function handlePhoneNumberChange(value: string): void {
    updateField('phoneNumber', value);
  }

  /**
   * Stores the verified address or clears the draft address.
   * @param address - The resolved address, if a house number is selected
   * @returns Nothing
   */
  function handleAddressChange(address: VerifiedAddress | null): void {
    setAddressError(false);
    updateField('address', address ?? initialValues.address);
  }

  /**
   * Clears the creation draft and resets the address field.
   * @returns Nothing
   */
  function resetForm(): void {
    setForm(initialValues);
    setAddressError(false);
    setAddressKey(
      /**
       * Advances the key so the address search field remounts.
       * @param key - The current address field key
       * @returns The next address field key
       */
      (key) => key + 1,
    );
  }

  /**
   * Clears the draft and the result of the last submission.
   * @returns Nothing
   */
  function handleCancel(): void {
    resetForm();
    setError(undefined);
    setValidation([]);
  }

  /**
   * Checks that a complete address is selected before creating the
   * municipality. Resets the form on success and preserves the entered values
   * if the request fails.
   * @param event - The form submission event.
   * @returns A promise that resolves after validation and submission
   */
  const handleSubmit = async (
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> => {
    event.preventDefault();
    setError(undefined);

    const fields = event.currentTarget.elements;
    const { codes, missingAddress } = validateDraft(form, fields);
    setAddressError(missingAddress);
    setValidation(codes);
    if (codes.length || missingAddress) {
      if (codes[0] === 'invalidName') {
        const name = fields.namedItem('name');
        if (name instanceof HTMLInputElement) name.focus();
      }
      return;
    }

    setSaving(true);

    try {
      const municipality = await createMunicipality(form);
      onCreated(municipality);
    } catch (error) {
      if (error instanceof MunicipalityValidationError) {
        setValidation([error.code]);
      } else {
        setError(
          error instanceof MunicipalityRequestError ? error.code : 'unknown',
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const saveMessages = {
    connection: t('municipality.create.connectionError'),
    invalidResponse: t('municipality.create.saveResponseError'),
    notFound: t('municipality.create.saveUnavailable'),
    unknown: t('municipality.create.error'),
  };

  return (
    <Box
      className="create-municipality-form"
      component="form"
      noValidate
      onSubmit={handleSubmit}
    >
      <Stack spacing={3}>
        {error && <Alert severity="error">{saveMessages[error]}</Alert>}

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: {
              xs: '1fr',
              md: 'repeat(2, minmax(0, 1fr))',
            },
            columnGap: { xs: 2, md: 5 },
            rowGap: 3,
          }}
        >
          <MunicipalityIdentityFields
            focusName={focusName}
            form={form}
            onNameChange={handleNameChange}
            onRegionChange={handleRegionChange}
            validation={validation}
          />
          <MunicipalityContactFields
            email={form.email}
            emailCode={
              validation.includes('invalidEmail')
                ? 'invalidEmail'
                : validation.includes('emailInUse')
                  ? 'emailInUse'
                  : undefined
            }
            onEmailChange={handleEmailChange}
            onPhoneNumberChange={handlePhoneNumberChange}
            phoneCode={
              validation.includes('invalidPhoneNumber')
                ? 'invalidPhoneNumber'
                : undefined
            }
            phoneNumber={form.phoneNumber}
          />
        </Box>

        <Box>
          <AddressSearch
            disabled={saving}
            error={getAddressError(validation, addressError, t)}
            key={addressKey}
            onChange={handleAddressChange}
            size="medium"
          />
        </Box>

        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={2}
          sx={{
            justifyContent: 'flex-end',
            mt: { xs: 3, md: 8 },
          }}
        >
          <Button disabled={saving} onClick={handleCancel} variant="outlined">
            {t('municipality.create.cancel')}
          </Button>

          <Button disabled={saving} type="submit" variant="contained">
            {t('municipality.create.save')}
          </Button>
        </Stack>
      </Stack>
    </Box>
  );
}

const regions = [
  'Region Hovedstaden',
  'Region Sjælland',
  'Region Syddanmark',
  'Region Midtjylland',
  'Region Nordjylland',
];

/**
 * Renders an option from the list of Danish regions.
 * @param region - The region name
 * @returns A region option
 */
function renderRegionOption(region: string): ReactElement {
  return (
    <MenuItem key={region} value={region}>
      {region}
    </MenuItem>
  );
}

/**
 * Focuses the name when the administrator starts another municipality.
 * @param input - The municipality name input, if mounted
 * @returns Nothing
 */
function focusMunicipalityName(input: HTMLInputElement | null): void {
  input?.focus();
}

/**
 * Renders fields for identifying a new municipality.
 * @param props - The focus preference, field values, callbacks and validation codes
 * @returns The name and region fields
 */
function MunicipalityIdentityFields({
  focusName,
  form,
  onNameChange,
  onRegionChange,
  validation,
}: {
  focusName: boolean;
  form: Pick<CreateMunicipality, 'name' | 'region'>;
  onNameChange: (value: string) => void;
  onRegionChange: (value: string) => void;
  validation: MunicipalityValidationError['code'][];
}): ReactElement {
  const { t } = useTranslation();

  /**
   * Reads the edited municipality name.
   * @param event - The name field change event
   * @returns Nothing
   */
  function handleNameChange(
    event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ): void {
    onNameChange(event.target.value);
  }

  /**
   * Reads the selected region.
   * @param event - The region field change event
   * @returns Nothing
   */
  function handleRegionChange(
    event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ): void {
    onRegionChange(event.target.value);
  }

  return (
    <>
      <TextField
        error={
          validation.includes('invalidName') || validation.includes('nameInUse')
        }
        fullWidth
        helperText={
          validation.includes('nameInUse')
            ? t('municipality.create.nameInUse')
            : validation.includes('invalidName')
              ? form.name.trim()
                ? t('municipality.create.invalidName')
                : t('municipality.create.requiredName')
              : undefined
        }
        inputRef={focusName ? focusMunicipalityName : undefined}
        label={t('municipality.create.name')}
        name="name"
        onChange={handleNameChange}
        required
        slotProps={{
          htmlInput: {
            pattern: /(?:\p{L}\p{M}*)+(?: +(?:\p{L}\p{M}*)+)*/u.source,
            title: t('municipality.create.nameFormat'),
          },
        }}
        value={form.name}
      />

      <TextField
        error={validation.includes('invalidRegion')}
        fullWidth
        helperText={
          validation.includes('invalidRegion') &&
          t('municipality.create.invalidRegion')
        }
        label={t('municipality.create.region')}
        onChange={handleRegionChange}
        required
        select
        value={form.region}
      >
        {regions.map(renderRegionOption)}
      </TextField>
    </>
  );
}
