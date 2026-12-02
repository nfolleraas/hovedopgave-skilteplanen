import { Autocomplete, TextField } from '@mui/material';
import { type ReactElement, useEffect, useRef, useState } from 'react';
import {
  type AddressSuggestion,
  lookupAddress,
  searchAddresses,
  type VerifiedAddress,
} from '../../api/addresses.api.js';

const minQueryLength = 2;
const maxQueryLength = 73;
const searchDelay = 250;

interface AddressAutocompleteProps {
  errorMessage?: string;
  initialAddress?: VerifiedAddress;
  onChange: (address: VerifiedAddress | null) => void;
}

/**
 * Renders a debounced search field backed by the shared Adressevælger client.
 *
 * @param props - Field error and callback for changes to the address selection.
 * @returns The address field with selectable road and address suggestions.
 */
export default function AddressAutocomplete({
  errorMessage,
  initialAddress,
  onChange,
}: AddressAutocompleteProps): ReactElement {
  const [selectedAddress, setSelectedAddress] =
    useState<AddressSuggestion | null>(
      initialAddress
        ? {
            id: 'company-address',
            title: `${initialAddress.street} ${initialAddress.houseNumber}, ${initialAddress.postalCode} ${initialAddress.city}`,
          }
        : null,
    );
  const [inputValue, setInputValue] = useState(selectedAddress?.title ?? '');
  const [options, setOptions] = useState<AddressSuggestion[]>([]);
  const [lookupState, setLookupState] = useState<'done' | 'failed' | null>(
    null,
  );
  const lookup = useRef<AbortController | null>(null);
  const [resolving, setResolving] = useState(false);

  useEffect(() => () => lookup.current?.abort(), []);

  /** Resolves a selected house number and ignores cancelled lookups. */
  async function resolveAddress(option: AddressSuggestion): Promise<void> {
    const controller = new AbortController();
    lookup.current = controller;
    setResolving(true);
    try {
      const address = await lookupAddress(option.id, controller.signal);
      if (!controller.signal.aborted) onChange(address);
    } catch {
      if (!controller.signal.aborted) setLookupState('failed');
    } finally {
      if (!controller.signal.aborted) setResolving(false);
    }
  }

  const query = inputValue.trim();

  useEffect(() => {
    if (query.length < minQueryLength || selectedAddress) {
      return;
    }

    const controller = new AbortController();

    const timeout = setTimeout(async () => {
      try {
        const addresses = await searchAddresses(query, controller.signal);
        if (!controller.signal.aborted) {
          setOptions(addresses);
          setLookupState('done');
        }
      } catch {
        if (!controller.signal.aborted) {
          setOptions([]);
          setLookupState('failed');
        }
      }
    }, searchDelay);

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [query, selectedAddress]);

  const lookupError =
    lookupState === 'failed'
      ? 'Adressesøgningen kunne ikke gennemføres. Prøv igen om lidt.'
      : lookupState === 'done' && options.length === 0
        ? 'Ingen adresser fundet. Kontrollér vejnavn, husnummer eller postnummer.'
        : undefined;
  const fieldError = errorMessage ?? lookupError;

  return (
    <Autocomplete
      filterOptions={(options) => options}
      getOptionKey={(option) => option.id}
      getOptionLabel={(option) => option.title}
      inputValue={inputValue}
      isOptionEqualToValue={(option, value) => option.id === value.id}
      loading={
        resolving ||
        (query.length >= minQueryLength && !selectedAddress && !lookupState)
      }
      loadingText="Søger efter adresser…"
      noOptionsText={
        lookupError ? '' : 'Søg med vejnavn og husnummer, fx Vestergade 1.'
      }
      onChange={(_, value) => {
        lookup.current?.abort();
        setResolving(false);
        const address = value && !value.searchText ? value : null;
        if (address) {
          setLookupState(null);
        } else if ((value?.title ?? '') !== query) {
          setOptions([]);
          setLookupState(null);
        }
        setSelectedAddress(address);
        setInputValue(value?.title ?? '');
        onChange(null);
        if (address) void resolveAddress(address);
      }}
      onInputChange={(_, value, reason) => {
        if (reason === 'input' || reason === 'clear') {
          lookup.current?.abort();
          setResolving(false);
          setInputValue(value);
          if (value.trim() !== query || selectedAddress) {
            setOptions([]);
            setLookupState(null);
          }
          setSelectedAddress(null);
          onChange(null);
        }
      }}
      options={options}
      renderInput={(params) => (
        <TextField
          {...params}
          error={Boolean(fieldError)}
          helperText={fieldError}
          label="Adresse"
          placeholder="Søg efter adresse med husnummer"
          required
          slotProps={{
            ...params.slotProps,
            htmlInput: {
              ...params.slotProps.htmlInput,
              maxLength: maxQueryLength,
            },
          }}
        />
      )}
      value={selectedAddress}
    />
  );
}
