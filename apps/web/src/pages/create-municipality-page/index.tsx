import {
  Alert,
  Box,
  Button,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import type { FormEvent, ReactElement } from 'react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  createMunicipality,
  MunicipalityRequestError,
  MunicipalityValidationError,
} from '../../api/municipalities.api.js';
import AddressAutocomplete from '../../components/address/address-autocomplete.js';
import { parseAddress } from '../../components/address/address-parser.js';
import AdminLayout from '../../components/layout/app-shell/admin-layout.js';
import PhoneNumberField from '../../components/municipality/phone-number-field.js';
import type { CreateMunicipality } from '../../types/municipality.types.js';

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
 * Renders the administrator form with region, contact details, and address
 * lookup and shows the outcome after submission.
 * @returns The administrator’s municipality creation form.
 */
export default function CreateMunicipalityPage(): ReactElement {
  const { t } = useTranslation();

  const [form, setForm] = useState<CreateMunicipality>(initialValues);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<
    MunicipalityRequestError['code'] | 'unknown'
  >();
  const [validation, setValidation] =
    useState<MunicipalityValidationError['code']>();
  const [addressError, setAddressError] = useState(false);
  const [addressKey, setAddressKey] = useState(0);

  /**
   * Updates one top-level form field while preserving the other values.
   * @param field - Field to update.
   * @param value - The new field value.
   */
  const updateField = (
    field: 'name' | 'region' | 'phoneNumber' | 'email',
    value: string,
  ): void => {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  /**
   * Restores the empty initial form values and clears the address search text.
   */
  const resetForm = (): void => {
    setForm(initialValues);
    setAddressError(false);
    setAddressKey((previous) => previous + 1);
  };

  /**
   * Checks that a complete address is selected before creating the
   * municipality. Resets the form on success and preserves the entered values
   * if the request fails.
   * @param event - The form submission event.
   */
  const handleSubmit = async (
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> => {
    event.preventDefault();
    setSuccess(false);
    setError(undefined);
    setValidation(undefined);

    const fields = event.currentTarget.elements;
    const name = fields.namedItem('name');
    const email = fields.namedItem('email');
    if (name instanceof HTMLInputElement && !name.validity.valid) {
      setValidation('invalidName');
      name.focus();
      return;
    }
    if (!form.region) {
      setValidation('invalidRegion');
      return;
    }
    if (!/^[0-9]{8}$/.test(form.phoneNumber)) {
      setValidation('invalidPhoneNumber');
      return;
    }
    if (email instanceof HTMLInputElement && !email.validity.valid) {
      setValidation('invalidEmail');
      email.focus();
      return;
    }

    if (
      !form.address.street ||
      !form.address.houseNumber ||
      !form.address.postalCode ||
      !form.address.city
    ) {
      setAddressError(true);
      return;
    }

    setSaving(true);

    try {
      await createMunicipality(form);
      resetForm();
      setSuccess(true);
    } catch (error) {
      if (error instanceof MunicipalityValidationError) {
        setValidation(error.code);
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
    <AdminLayout>
      <title>{t('municipality.create.title')}</title>
      <Box sx={{ width: '100%', maxWidth: 850 }}>
        <Typography component="h1" sx={{ mb: 4, fontWeight: 600 }} variant="h4">
          {t('municipality.create.title')}
        </Typography>

        <Box
          className="create-municipality-form"
          component="form"
          noValidate
          onSubmit={handleSubmit}
        >
          <Stack spacing={3}>
            {success && (
              <Alert severity="success">
                {t('municipality.create.success')}
              </Alert>
            )}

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
              <TextField
                error={
                  validation === 'invalidName' || validation === 'nameInUse'
                }
                fullWidth
                helperText={
                  validation === 'nameInUse'
                    ? t('municipality.create.nameInUse')
                    : validation === 'invalidName'
                      ? t('municipality.create.invalidName')
                      : undefined
                }
                label={t('municipality.create.name')}
                name="name"
                onChange={(event) => updateField('name', event.target.value)}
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
                error={validation === 'invalidRegion'}
                fullWidth
                helperText={
                  validation === 'invalidRegion' &&
                  t('municipality.create.invalidRegion')
                }
                label={t('municipality.create.region')}
                onChange={(event) => updateField('region', event.target.value)}
                required
                select
                value={form.region}
              >
                {[
                  'Region Hovedstaden',
                  'Region Sjælland',
                  'Region Syddanmark',
                  'Region Midtjylland',
                  'Region Nordjylland',
                ].map((region) => (
                  <MenuItem key={region} value={region}>
                    {region}
                  </MenuItem>
                ))}
              </TextField>

              <PhoneNumberField
                error={
                  validation === 'invalidPhoneNumber' ||
                  validation === 'phoneNumberInUse'
                }
                helperText={
                  validation === 'invalidPhoneNumber'
                    ? t('municipality.update.invalidPhoneNumber')
                    : validation === 'phoneNumberInUse'
                      ? t('municipality.update.phoneNumberInUse')
                      : undefined
                }
                onChange={(value) => updateField('phoneNumber', value)}
                value={form.phoneNumber}
              />

              <TextField
                autoComplete="email"
                error={
                  validation === 'invalidEmail' || validation === 'emailInUse'
                }
                fullWidth
                helperText={
                  validation === 'invalidEmail'
                    ? t('municipality.update.invalidEmail')
                    : validation === 'emailInUse'
                      ? t('municipality.update.emailInUse')
                      : undefined
                }
                label={t('municipality.create.email')}
                name="email"
                onChange={(event) => updateField('email', event.target.value)}
                required
                slotProps={{
                  htmlInput: { pattern: /[^@]+@[^@]+\.[^@]+/.source },
                }}
                type="email"
                value={form.email}
              />
            </Box>

            <Box>
              <AddressAutocomplete
                errorMessage={
                  addressError || validation === 'invalidAddress'
                    ? t('municipality.create.addressError')
                    : validation === 'invalidPostalCode'
                      ? t('municipality.update.invalidPostalCode')
                      : undefined
                }
                key={addressKey}
                onChange={(address) => {
                  setAddressError(false);

                  if (!address) {
                    setForm((previous) => ({
                      ...previous,
                      address: initialValues.address,
                    }));
                    return;
                  }

                  try {
                    const parsedAddress = parseAddress(address);

                    setForm((previous) => ({
                      ...previous,
                      address: parsedAddress,
                    }));
                  } catch {
                    setAddressError(true);
                    setForm((previous) => ({
                      ...previous,
                      address: initialValues.address,
                    }));
                  }
                }}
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
              <Button
                disabled={saving}
                onClick={() => {
                  resetForm();
                  setError(undefined);
                  setValidation(undefined);
                  setSuccess(false);
                }}
                variant="outlined"
              >
                {t('municipality.create.cancel')}
              </Button>

              <Button disabled={saving} type="submit" variant="contained">
                {t('municipality.create.save')}
              </Button>
            </Stack>
          </Stack>
        </Box>
      </Box>
    </AdminLayout>
  );
}
