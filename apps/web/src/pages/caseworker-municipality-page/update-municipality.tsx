import {
  Alert,
  Box,
  Button,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import type { FormEvent, ReactElement } from 'react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { generatePath, Link } from 'react-router';
import { mapMunicipalityToForm } from '../../api/mappers/municipalities.mapper.js';
import {
  getMunicipality,
  MunicipalityRequestError,
  MunicipalityValidationError,
  updateMunicipality,
} from '../../api/municipalities.api.js';
import { routePaths } from '../../app/route-paths.js';
import PhoneNumberField from '../../components/municipality/phone-number-field.js';
import { AddressSearch } from '../../components/ui/address-search/address-search.js';
import type {
  Municipality,
  UpdateMunicipality as MunicipalityUpdate,
} from '../../types/municipality.types.js';

/**
 * Fetches the municipality for the given ID and shows a loading status, an
 * error, or the edit form populated with saved values.
 * @param props - The municipality identifier and edit mode
 * @returns The municipality view
 */
export default function UpdateMunicipality({
  editing,
  municipalityId,
}: {
  editing: boolean;
  municipalityId: number;
}): ReactElement {
  const { t } = useTranslation();
  const [municipality, setMunicipality] = useState<Municipality>();
  const [loadError, setLoadError] = useState(false);

  useEffect(
    /**
     * Loads the municipality and cancels the request when the effect is cleaned up.
     * @returns The request cleanup callback
     */
    () => {
      const controller = new AbortController();
      let ignore = false;

      /**
       * Fetches municipality details and updates the component only while the
       * request is still active.
       * @returns Nothing
       */
      async function loadMunicipality(): Promise<void> {
        try {
          const result = await getMunicipality(
            municipalityId,
            controller.signal,
          );
          if (!ignore) {
            setMunicipality(result);
          }
        } catch {
          if (!ignore) {
            setLoadError(true);
          }
        }
      }

      void loadMunicipality();
      /**
       * Aborts the active municipality request.
       * @returns Nothing
       */
      function cancelRequest(): void {
        ignore = true;
        controller.abort();
      }

      return cancelRequest;
    },
    [municipalityId],
  );

  if (loadError) {
    return <Alert severity="error">{t('municipality.update.loadError')}</Alert>;
  }

  if (!municipality) {
    return (
      <Typography role="status">{t('municipality.update.loading')}</Typography>
    );
  }

  if (editing) {
    return (
      <MunicipalityUpdateForm
        municipality={municipality}
        onSaved={setMunicipality}
      />
    );
  }

  const { address, email, name, phoneNumber } = municipality;
  return (
    <Stack spacing={2}>
      <Typography component="h2" variant="h6">
        {name}
      </Typography>
      <Box component="dl">
        <dt>{t('municipality.update.email')}</dt>
        <dd>{email}</dd>
        <dt>{t('municipality.update.phoneNumber')}</dt>
        <dd>{phoneNumber}</dd>
        <dt>{t('address.label')}</dt>
        <dd>
          {address.street} {address.houseNumber}, {address.postalCode}{' '}
          {address.city}
        </dd>
      </Box>
    </Stack>
  );
}

/**
 * Checks whether the selected address differs from the saved address.
 * @param address - The selected address, if any
 * @param saved - The last saved address
 * @returns Whether a different address has been selected
 */
function hasAddressChanged(
  address: MunicipalityUpdate['address'] | null,
  saved: MunicipalityUpdate['address'],
): boolean {
  return (
    address !== null &&
    (address.street !== saved.street ||
      address.houseNumber !== saved.houseNumber ||
      address.postalCode !== saved.postalCode ||
      address.city !== saved.city)
  );
}

/**
 * Resolves the fields affected by a municipality validation error.
 * @param code - The active validation error code
 * @param messages - The translated messages for each validation error
 * @returns The invalid field indicators and any address error message
 */
function getFieldValidation(
  code: MunicipalityValidationError['code'] | undefined,
  messages: Partial<Record<MunicipalityValidationError['code'], string>>,
): {
  emailValidationMessage: string | undefined;
  phoneValidationMessage: string | undefined;
  addressValidationMessage: string | undefined;
} {
  return {
    emailValidationMessage:
      code === 'invalidEmail' || code === 'emailInUse'
        ? messages[code]
        : undefined,
    phoneValidationMessage:
      code === 'invalidPhoneNumber' || code === 'phoneNumberInUse'
        ? messages[code]
        : undefined,
    addressValidationMessage:
      code === 'invalidAddress' ||
      code === 'invalidPostalCode' ||
      code === 'addressInUse'
        ? messages[code]
        : undefined,
  };
}

/**
 * Lets the caseworker edit the municipality’s email address, phone number, and
 * address.
 * @param props - The municipality and callback for updating the shared view
 * @returns The municipality update form
 */
function MunicipalityUpdateForm({
  municipality,
  onSaved,
}: {
  municipality: Municipality;
  onSaved: (municipality: Municipality) => void;
}): ReactElement {
  const { t } = useTranslation();
  const [saved, setSaved] = useState(
    /**
     * Converts the initial municipality data to editable form values.
     * @returns The initial form values
     */
    () => mapMunicipalityToForm(municipality),
  );
  const [email, setEmail] = useState(saved.email);
  const [phoneNumber, setPhoneNumber] = useState(saved.phoneNumber);
  const [address, setAddress] = useState<MunicipalityUpdate['address'] | null>(
    saved.address,
  );
  const [addressKey, setAddressKey] = useState(0);
  const [status, setStatus] = useState<'idle' | 'saving' | 'success' | 'error'>(
    'idle',
  );
  const [validationCode, setValidationCode] =
    useState<MunicipalityValidationError['code']>();
  const [requestCode, setRequestCode] =
    useState<MunicipalityRequestError['code']>();
  const saving = status === 'saving';
  const hasChanges =
    email !== saved.email ||
    phoneNumber !== saved.phoneNumber ||
    hasAddressChanged(address, saved.address);
  const canSave = !saving && address !== null && hasChanges;
  const validationMessages: Partial<
    Record<MunicipalityValidationError['code'], string>
  > = {
    invalidEmail: t('municipality.update.invalidEmail'),
    emailInUse: t('municipality.update.emailInUse'),
    phoneNumberInUse: t('municipality.update.phoneNumberInUse'),
    invalidPhoneNumber: t('municipality.update.invalidPhoneNumber'),
    invalidAddress: t('municipality.update.addressError'),
    addressInUse: t('municipality.update.addressInUse'),
    invalidPostalCode: t('municipality.update.invalidPostalCode'),
    staleMunicipality: t('municipality.update.staleMunicipality'),
  };
  const requestMessages = {
    connection: t('municipality.update.connectionError'),
    invalidResponse: t('municipality.update.saveResponseError'),
    notFound: t('municipality.update.notFound'),
  };

  const {
    emailValidationMessage,
    phoneValidationMessage,
    addressValidationMessage,
  } = getFieldValidation(
    status === 'error' ? validationCode : undefined,
    validationMessages,
  );

  /**
   * Restores the supplied form values and remounts the address field with the
   * saved address, clearing any active search.
   * @param values - The saved contact details and address
   * @returns Nothing
   */
  function resetForm(values: MunicipalityUpdate): void {
    setEmail(values.email);
    setPhoneNumber(values.phoneNumber);
    setAddress(values.address);
    setAddressKey(
      /**
       * Forces the address field to reset by changing its key.
       * @param key - The current address field key
       * @returns The next address field key
       */
      (key) => key + 1,
    );
  }

  /**
   * Checks the selected address and sends only changed fields to the
   * API. Shows the saved response on success and keeps the draft on failure.
   * @param event - The form submission event
   * @returns Nothing
   */
  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();

    if (!canSave || !address) {
      return;
    }

    const emailField = event.currentTarget.elements.namedItem('email');
    const invalidCode = !/^[0-9]{8}$/.test(phoneNumber)
      ? 'invalidPhoneNumber'
      : emailField instanceof HTMLInputElement && !emailField.validity.valid
        ? 'invalidEmail'
        : undefined;
    setRequestCode(undefined);
    if (invalidCode) {
      setValidationCode(invalidCode);
      setStatus('error');
      return;
    }

    setStatus('saving');
    const changedAddress = hasAddressChanged(address, saved.address);
    const changedEmail = email !== saved.email;
    const changedPhone = phoneNumber !== saved.phoneNumber;

    try {
      const updated = await updateMunicipality(municipality.id, {
        address: changedAddress ? address : undefined,
        email: changedEmail ? email : undefined,
        phoneNumber: changedPhone ? phoneNumber : undefined,
        expected: {
          address: changedAddress ? saved.address : undefined,
          email: changedEmail ? saved.email : undefined,
          phoneNumber: changedPhone ? saved.phoneNumber : undefined,
        },
      });
      const values = mapMunicipalityToForm(updated);
      onSaved(updated);
      setSaved(values);
      resetForm(values);
      setStatus('success');
    } catch (error) {
      setRequestCode(
        error instanceof MunicipalityRequestError ? error.code : undefined,
      );
      setValidationCode(
        error instanceof MunicipalityValidationError ? error.code : undefined,
      );
      setStatus('error');
    }
  }

  return (
    <Box aria-busy={saving} component="form" noValidate onSubmit={handleSubmit}>
      <Stack spacing={3}>
        <Typography component="h2" variant="h6">
          {municipality.name}
        </Typography>
        {status === 'success' && (
          <Alert role="status" severity="success">
            {t('municipality.update.success')}
          </Alert>
        )}
        {status === 'error' && (
          <Alert severity="error">
            {requestCode
              ? requestMessages[requestCode]
              : validationCode
                ? validationMessages[validationCode]
                : t('municipality.update.saveError')}
          </Alert>
        )}

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' },
            columnGap: { xs: 2, md: 5 },
            rowGap: 3,
          }}
        >
          <PhoneNumberField
            disabled={saving}
            errorMessage={phoneValidationMessage}
            onChange={setPhoneNumber}
            value={phoneNumber}
          />
          <TextField
            autoComplete="email"
            disabled={saving}
            error={Boolean(emailValidationMessage)}
            fullWidth
            helperText={emailValidationMessage}
            label={t('municipality.update.email')}
            name="email"
            onChange={
              /**
               * Keeps the email draft in sync with the input.
               * @param event - The email input change event
               * @returns Nothing
               */
              (event) => setEmail(event.target.value)
            }
            required
            slotProps={{ htmlInput: { pattern: /[^@]+@[^@]+\.[^@]+/.source } }}
            type="email"
            value={email}
          />
        </Box>

        <AddressSearch
          disabled={saving}
          error={addressValidationMessage}
          initialAddress={saved.address}
          key={addressKey}
          onChange={setAddress}
        />

        {status === 'idle' && !hasChanges && address !== null && (
          <Typography color="text.secondary" variant="body2">
            {t('municipality.update.noChanges')}
          </Typography>
        )}

        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={2}
          sx={{ justifyContent: 'flex-end', mt: { xs: 3, md: 8 } }}
        >
          <Button
            component={Link}
            disabled={saving}
            to={generatePath(routePaths.caseworkerMunicipality, {
              municipalityId: String(municipality.id),
            })}
            variant="outlined"
          >
            {t('municipality.update.cancel')}
          </Button>
          <Button disabled={!canSave} type="submit" variant="contained">
            {saving
              ? t('municipality.update.saving')
              : t('municipality.update.save')}
          </Button>
        </Stack>
      </Stack>
    </Box>
  );
}
