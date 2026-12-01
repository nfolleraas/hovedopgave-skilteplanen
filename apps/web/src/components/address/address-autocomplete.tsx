import { Autocomplete, TextField } from '@mui/material';
import type { ReactElement } from 'react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  type AddressSuggestion,
  searchAddresses,
} from '../../api/municipality-addresses.api.js';

interface AddressAutocompleteProps {
  disabled?: boolean;
  errorMessage?: string;
  initialAddressText?: string;
  onChange: (address: AddressSuggestion | null) => void;
}

/**
 * Fetches address suggestions after the user pauses typing for 250 ms. Cancels
 * outdated requests and passes the chosen suggestion or null to the form. An
 * existing address can be displayed without starting a search.
 */
export default function AddressAutocomplete({
  disabled,
  errorMessage,
  initialAddressText = '',
  onChange,
}: AddressAutocompleteProps): ReactElement {
  const { t } = useTranslation();
  const [lookupFailed, setLookupFailed] = useState(false);
  const [inputValue, setInputValue] = useState(initialAddressText);
  const [open, setOpen] = useState(false);
  const [hasEdited, setHasEdited] = useState(false);
  const [options, setOptions] = useState<AddressSuggestion[] | null>(null);
  const [selectedAddress, setSelectedAddress] =
    useState<AddressSuggestion | null>(null);

  useEffect(() => {
    if (!hasEdited || inputValue.trim().length < 2 || selectedAddress) {
      return;
    }

    const controller = new AbortController();

    const timeout = setTimeout(async () => {
      try {
        const addresses = await searchAddresses(
          inputValue.trim(),
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setOptions(addresses);
        }
      } catch {
        if (!controller.signal.aborted) {
          setLookupFailed(true);
          setOptions([]);
        }
      }
    }, 250);

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [hasEdited, inputValue, selectedAddress]);

  return (
    <Autocomplete
      clearOnBlur={!initialAddressText}
      disabled={disabled}
      filterOptions={(options) => options}
      getOptionKey={(option) => option.id}
      getOptionLabel={(option) => option.titel}
      inputValue={inputValue}
      loading={
        hasEdited &&
        inputValue.trim().length >= 2 &&
        !selectedAddress &&
        !options
      }
      loadingText={t('permit.map.search.searching')}
      noOptionsText={
        lookupFailed ? t('address.lookupError') : t('address.noOptions')
      }
      onChange={(_, value) => {
        if (value?.type === 'navngivenvejpostnummer') {
          setSelectedAddress(null);
          setInputValue(value.titel);
          if (value.titel !== inputValue) setOptions(null);
          setOpen(true);
          onChange(null);
          return;
        }
        setOpen(false);
        setSelectedAddress(value);
        setInputValue(value?.titel ?? '');
        onChange(value);
      }}
      onClose={(_, reason) => {
        if (reason !== 'selectOption') setOpen(false);
      }}
      onInputChange={(_, value, reason) => {
        if (reason === 'input' || reason === 'clear') {
          setHasEdited(true);
          setLookupFailed(false);
          setOptions(null);
          setInputValue(value);
          setSelectedAddress(null);
          onChange(null);
        }
      }}
      onOpen={() => setOpen(true)}
      open={open}
      options={options ?? []}
      renderInput={(params) => (
        <TextField
          {...params}
          error={Boolean(errorMessage) || lookupFailed}
          helperText={
            lookupFailed
              ? t('address.lookupError')
              : (errorMessage ?? t('address.help'))
          }
          label={t('address.label')}
          placeholder={t('address.placeholder')}
          required
          slotProps={{
            ...params.slotProps,
            htmlInput: { ...params.slotProps.htmlInput, maxLength: 73 },
          }}
        />
      )}
      value={selectedAddress}
    />
  );
}
