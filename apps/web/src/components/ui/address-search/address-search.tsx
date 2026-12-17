import { Autocomplete, TextField } from '@mui/material';
import type { ReactElement } from 'react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  type AddressSuggestion,
  lookupAddress,
  searchAddresses,
  type VerifiedAddress,
} from '../../../api/addresses.api.js';
import { reportError } from '../../../lib/report-error.js';

interface AddressSearchProps {
  disabled?: boolean;
  variant?: 'applicant';
  size?: 'small' | 'medium';
  error?: string;
  initialAddress?: VerifiedAddress;
  initialAddressId?: string;
  onChange: (address: VerifiedAddress | null, id: string | null) => void;
}

interface AddressSearchFeedbackOptions {
  isApplicant: boolean;
  failed: boolean;
  noMatches: boolean;
  pending: boolean;
  error?: string;
  translate: (key: string) => string;
}

/**
 * Selects translated address field feedback for the current search state.
 * @param options - Search state, variant, and translation callback
 * @returns The translated search status, hint, and field feedback
 */
function getAddressSearchFeedback(options: AddressSearchFeedbackOptions): {
  helperText: string | undefined;
  searchHint: string;
  searchStatus: string;
} {
  const {
    isApplicant,
    failed,
    noMatches,
    pending,
    error,
    translate: t,
  } = options;
  const searchHint = isApplicant
    ? t('applicantRegistration.addressHint')
    : t('actors.addressSearchHint');
  const searchStatus = isApplicant
    ? t('applicantRegistration.addressSearching')
    : t('actors.addressSearching');

  let helperText = error;
  if (failed) {
    helperText = isApplicant
      ? t('applicantRegistration.errors.addressSearch')
      : t('actors.errors.addressLookup');
  } else if (!error) {
    if (noMatches) {
      helperText = t('applicantRegistration.errors.addressNoMatches');
    } else if (pending) {
      helperText = searchStatus;
    } else if (!isApplicant) {
      helperText = searchHint;
    }
  }

  return { helperText, searchHint, searchStatus };
}

/**
 * Renders a debounced address search that resolves selected house numbers to
 * verified addresses and supports an existing address selection.
 * @param props - Initial address, input state, and selection change callback
 * @returns The address search input with lookup feedback and suggestions
 */
export function AddressSearch({
  disabled,
  error,
  initialAddress,
  initialAddressId,
  onChange,
  size: requestedSize,
  variant,
}: AddressSearchProps): ReactElement {
  const { t } = useTranslation();
  const isApplicant = variant === 'applicant';
  const size = requestedSize ?? (isApplicant ? 'medium' : 'small');
  const [searched, setSearched] = useState(false);
  const initialAddressOption = initialAddress
    ? {
        id: initialAddressId ?? 'saved-address',
        title: `${initialAddress.street} ${initialAddress.houseNumber}, ${initialAddress.postalCode} ${initialAddress.city}`,
      }
    : null;
  const [query, setQuery] = useState(initialAddressOption?.title ?? '');
  const [options, setOptions] = useState<AddressSuggestion[]>([]);
  const [selected, setSelected] = useState<AddressSuggestion | null>(
    initialAddressOption,
  );
  const [searching, setSearching] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [failed, setFailed] = useState(false);
  const searchController = useRef<AbortController | null>(null);
  const lookupController = useRef<AbortController | null>(null);

  useEffect(() => {
    if (selected || query.trim().length < 3) return;
    const controller = new AbortController();
    searchController.current = controller;
    const timer = setTimeout(async () => {
      try {
        const suggestions = await searchAddresses(
          query.trim(),
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setOptions(suggestions);
          setSearched(true);
        }
      } catch (error: unknown) {
        if (!controller.signal.aborted) {
          reportError('Address search failed', error);
          setFailed(true);
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, selected]);

  useEffect(() => () => lookupController.current?.abort(), []);

  /**
   * Replaces the search text, cancelling pending requests and clearing the
   * previously verified address.
   * @param text - Replacement address search text
   * @returns Nothing
   */
  function changeQuery(text: string): void {
    searchController.current?.abort();
    lookupController.current?.abort();
    setQuery(text);
    setOptions([]);
    setSelected(null);
    setFailed(false);
    setSearched(false);
    setResolving(false);
    setSearching(text.trim().length >= 3);
    onChange(null, null);
  }

  /**
   * Clears the selection, refines the search, or resolves a house-number
   * suggestion, publishing the address only if its lookup is still current.
   * @param option - Selected suggestion, or null to clear the selection
   * @returns A promise that resolves after any address lookup
   */
  async function selectAddress(
    option: AddressSuggestion | null,
  ): Promise<void> {
    if (!option) {
      changeQuery('');
      return;
    }
    if (option.searchText) {
      if (isApplicant && option.searchText === query.trim()) return;
      changeQuery(isApplicant ? option.searchText : `${option.searchText} `);
      return;
    }
    searchController.current?.abort();
    lookupController.current?.abort();
    const controller = new AbortController();
    lookupController.current = controller;
    setSelected(option);
    setQuery(option.title);
    setOptions([option]);
    setSearching(false);
    setResolving(true);
    setFailed(false);
    onChange(null, null);
    try {
      const address = await lookupAddress(option.id, controller.signal);
      if (!controller.signal.aborted) onChange(address, option.id);
    } catch (error: unknown) {
      if (!controller.signal.aborted) {
        reportError('Address lookup failed', error);
        setFailed(true);
      }
    } finally {
      if (!controller.signal.aborted) setResolving(false);
    }
  }

  const pending = searching || resolving;
  const noMatches = isApplicant && searched && options.length === 0;
  const { helperText, searchHint, searchStatus } = getAddressSearchFeedback({
    isApplicant,
    failed,
    noMatches,
    pending,
    error,
    translate: t,
  });

  return (
    <Autocomplete
      autoHighlight={!isApplicant}
      clearText={t('actors.addressClear')}
      closeText={t('actors.addressClose')}
      disabled={disabled}
      filterOptions={(suggestions) => suggestions}
      getOptionKey={(option) => option.id}
      getOptionLabel={(option) => option.title}
      inputValue={query}
      isOptionEqualToValue={(option, value) => option.id === value.id}
      loading={pending}
      loadingText={searchStatus}
      noOptionsText={
        query.trim().length < 3 ? searchHint : t('actors.addressNoMatches')
      }
      onChange={(_event, option) => void selectAddress(option)}
      onInputChange={(_event, text, reason) => {
        if (reason === 'input' || reason === 'clear') changeQuery(text);
      }}
      openText={t('actors.addressOpen')}
      options={options}
      renderInput={(params) => (
        <TextField
          {...params}
          error={Boolean(error) || failed || noMatches}
          helperText={helperText}
          label={t('actors.address')}
          name="address"
          placeholder={
            isApplicant
              ? t('applicantRegistration.addressPlaceholder')
              : t('actors.addressPlaceholder')
          }
          required
          size={size}
          slotProps={{
            ...params.slotProps,
            htmlInput: {
              ...params.slotProps.htmlInput,
              maxLength: isApplicant ? 73 : undefined,
            },
          }}
        />
      )}
      size={size}
      value={selected}
    />
  );
}
