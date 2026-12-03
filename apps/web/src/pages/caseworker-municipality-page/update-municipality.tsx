import { Alert, Box, Button, Stack, Typography } from '@mui/material';
import type { FormEvent, ReactElement } from 'react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { mapMunicipalityToForm } from '../../api/mappers/municipalities.mapper.js';
import {
  getMunicipality,
  MunicipalityRequestError,
  MunicipalityValidationError,
  updateMunicipality,
} from '../../api/municipalities.api.js';
import type { AddressSuggestion } from '../../api/municipality-addresses.api.js';
import AddressAutocomplete from '../../components/address/address-autocomplete.js';
import { parseAddress } from '../../components/address/address-parser.js';
import MunicipalityContactFields from '../../components/municipality/municipality-contact-fields.js';
import type {
  Municipality,
  UpdateMunicipality as MunicipalityUpdate,
} from '../../types/municipality.types.js';

/**
 * Fetches the municipality for the given ID and shows a loading status, an
 * error, or the edit form populated with saved values.
 * @param props - The selected municipality ID and whether to show the edit form.
 * @returns The municipality details or edit form.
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
  const [loadError, setLoadError] = useState<
    MunicipalityRequestError['code'] | 'unknown'
  >();

  useEffect(
    /**
     * Loads the selected municipality and cancels the previous request on cleanup.
     * @returns The request cleanup function
     */
    function loadSelectedMunicipality() {
      const controller = new AbortController();
      let ignore = false;

      /**
       * Applies the response while the municipality request is active.
       * @returns A promise that resolves after processing the response
       */
      async function loadMunicipality(): Promise<void> {
        try {
          const result = await getMunicipality(
            municipalityId,
            controller.signal,
          );
          if (!ignore) setMunicipality(result);
        } catch (error) {
          if (!ignore) {
            setLoadError(
              error instanceof MunicipalityRequestError
                ? error.code
                : 'unknown',
            );
          }
        }
      }

      void loadMunicipality();

      /**
       * Prevents writes from the old request and aborts it.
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
    const loadMessages = {
      notFound: t('municipality.update.notFound'),
      connection: t('municipality.update.loadConnectionError'),
      invalidResponse: t('municipality.update.loadResponseError'),
      unknown: t('municipality.update.loadError'),
    };
    return <Alert severity="error">{loadMessages[loadError]}</Alert>;
  }

  if (!municipality) {
    return (
      <Typography role="status">{t('municipality.update.loading')}</Typography>
    );
  }

  if (editing) {
    return <MunicipalityUpdateForm municipality={municipality} />;
  }

  const { address, email, name, phoneNumber } = municipality;
  return (
    <Stack spacing={2}>
      <Typography component="h2" variant="h6">
        {name}
      </Typography>
      <Box component="dl">
        <dt>{t('municipality.create.email')}</dt>
        <dd>{email}</dd>
        <dt>{t('municipality.create.phoneNumber')}</dt>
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
 * Compares a selected address with the last saved address.
 * @param address - The selected address, if any
 * @param savedAddress - The address returned by the last save
 * @returns Whether a selected address differs from the saved one
 */
function hasAddressChanged(
  address: MunicipalityUpdate['address'] | null,
  savedAddress: MunicipalityUpdate['address'],
): boolean {
  return (
    address !== null &&
    (address.street !== savedAddress.street ||
      address.houseNumber !== savedAddress.houseNumber ||
      address.postalCode !== savedAddress.postalCode ||
      address.city !== savedAddress.city)
  );
}

type SaveStatus = 'idle' | 'saving' | 'success' | 'error';

/**
 * Announces the result of saving municipality details.
 * @param props - The submission status and optional validation message
 * @returns A success or error alert when the submission finishes
 */
function MunicipalitySaveFeedback({
  status,
  validationMessage,
}: {
  status: SaveStatus;
  validationMessage?: string;
}): ReactElement | null {
  const { t } = useTranslation();
  if (status === 'success') {
    return (
      <Alert role="status" severity="success">
        {t('municipality.update.success')}
      </Alert>
    );
  }
  if (status === 'error') {
    return (
      <Alert severity="error">
        {validationMessage ?? t('municipality.update.saveError')}
      </Alert>
    );
  }
  return null;
}

/**
 * Lets the caseworker edit the municipality’s email address, phone number, and
 * address. Keeps a copy of the last saved values so the form can be reset.
 * @param props - The municipality whose details are being edited.
 * @returns The municipality edit form.
 */
function MunicipalityUpdateForm({
  municipality,
}: {
  municipality: Municipality;
}): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [saved, setSaved] = useState(
    /**
     * Maps the loaded municipality to the initial form values.
     * @returns The initial editable values
     */
    () => mapMunicipalityToForm(municipality),
  );
  const [email, setEmail] = useState(saved.email);
  const [phoneNumber, setPhoneNumber] = useState(saved.phoneNumber);
  const [address, setAddress] = useState<MunicipalityUpdate['address'] | null>(
    saved.address,
  );
  const [addressKey, setAddressKey] = useState(0);
  const [addressError, setAddressError] = useState(false);
  const [status, setStatus] = useState<SaveStatus>('idle');
  const [validationCode, setValidationCode] = useState<
    MunicipalityValidationError['code'] | MunicipalityRequestError['code']
  >();
  const saving = status === 'saving';
  const hasChanges =
    email !== saved.email ||
    phoneNumber !== saved.phoneNumber ||
    hasAddressChanged(address, saved.address);
  const canSave = !saving && address !== null && hasChanges;
  const validationMessages = {
    invalidName: t('municipality.create.invalidName'),
    nameInUse: t('municipality.create.nameInUse'),
    invalidRegion: t('municipality.create.invalidRegion'),
    connection: t('municipality.update.connectionError'),
    notFound: t('municipality.update.notFound'),
    invalidResponse: t('municipality.update.saveResponseError'),
    invalidEmail: t('municipality.update.invalidEmail'),
    emailInUse: t('municipality.update.emailInUse'),
    phoneNumberInUse: t('municipality.update.phoneNumberInUse'),
    invalidPhoneNumber: t('municipality.update.invalidPhoneNumber'),
    invalidAddress: t('municipality.create.addressError'),
    invalidPostalCode: t('municipality.update.invalidPostalCode'),
  };

  const activeError = status === 'error' ? validationCode : undefined;
  const addressValidationMessage =
    activeError === 'invalidAddress' || activeError === 'invalidPostalCode'
      ? validationMessages[activeError]
      : undefined;

  /**
   * Restores the supplied form values and remounts the address field with the
   * saved address, clearing any active search.
   * @param values - The last saved values.
   * @returns Nothing
   */
  function resetForm(values: MunicipalityUpdate): void {
    setEmail(values.email);
    setPhoneNumber(values.phoneNumber);
    setAddress(values.address);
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
   * Checks the selected address and sends the three editable fields to the
   * API. Shows the saved response on success and keeps the draft on failure.
   * @param event - The form submission event.
   * @returns A promise that resolves after validation and submission
   */
  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();

    if (!canSave || !address) {
      return;
    }

    const emailInput = event.currentTarget.elements.namedItem('email');
    if (!/^[0-9]{8}$/.test(phoneNumber)) {
      setValidationCode('invalidPhoneNumber');
      setStatus('error');
      return;
    }
    if (emailInput instanceof HTMLInputElement && !emailInput.validity.valid) {
      setValidationCode('invalidEmail');
      setStatus('error');
      emailInput.focus();
      return;
    }

    setStatus('saving');

    try {
      const updated = await updateMunicipality(municipality.id, {
        address,
        email,
        phoneNumber,
      });
      const values = mapMunicipalityToForm(updated);
      setSaved(values);
      resetForm(values);
      setStatus('success');
    } catch (error) {
      setValidationCode(
        error instanceof MunicipalityValidationError ||
          error instanceof MunicipalityRequestError
          ? error.code
          : undefined,
      );
      setStatus('error');
    }
  }

  /**
   * Parses the selected address or clears the draft address on failure.
   * @param suggestion - The active address suggestion, if any
   * @returns Nothing
   */
  function handleAddressChange(suggestion: AddressSuggestion | null): void {
    setAddressError(false);
    try {
      setAddress(suggestion ? parseAddress(suggestion) : null);
    } catch {
      setAddress(null);
      setAddressError(true);
    }
  }

  /**
   * Returns to the municipality details without saving the draft.
   * @returns Nothing
   */
  function handleCancel(): void {
    void navigate(`/sagsbehandler/kommuner/${municipality.id}`);
  }

  return (
    <Box
      aria-busy={saving}
      className="update-municipality-form"
      component="form"
      noValidate
      onSubmit={handleSubmit}
    >
      <Stack spacing={3}>
        <Typography component="h2" variant="h6">
          {municipality.name}
        </Typography>
        <MunicipalitySaveFeedback
          status={status}
          validationMessage={activeError && validationMessages[activeError]}
        />

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' },
            columnGap: { xs: 2, md: 5 },
            rowGap: 3,
          }}
        >
          <MunicipalityContactFields
            disabled={saving}
            email={email}
            onEmailChange={setEmail}
            onPhoneNumberChange={setPhoneNumber}
            phoneNumber={phoneNumber}
            validationCode={activeError}
          />
        </Box>

        <AddressAutocomplete
          disabled={saving}
          errorMessage={
            addressError || address === null
              ? t('municipality.create.addressError')
              : addressValidationMessage
          }
          initialAddressText={`${saved.address.street} ${saved.address.houseNumber}, ${saved.address.postalCode} ${saved.address.city}`}
          key={addressKey}
          onChange={handleAddressChange}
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
          <Button disabled={saving} onClick={handleCancel} variant="outlined">
            {t('municipality.create.cancel')}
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
