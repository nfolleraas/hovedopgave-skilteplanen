import SearchIcon from '@mui/icons-material/Search';
import {
  Autocomplete,
  Box,
  ClickAwayListener,
  IconButton,
  Paper,
  TextField,
  Typography,
} from '@mui/material';
import {
  type Ref,
  type SubmitEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  lookupAddressDetails,
  searchAddresses,
} from '../../../api/addresses.api';
import {
  isRoadSearchResult,
  type RoadSearchOption,
  roadSearchService,
} from '../../../api/road-search.api';
import type { RoadSearchResult } from '../../../types/area.types';
import { visuallyHidden } from '../visuallyHidden';

const maxQueryLength = 73;
const minQueryLength = 3;
const suggestionLimit = 5;
const searchDelay = 300;

type SearchMatch = {
  road?: RoadSearchOption;
  addressId?: string;
  label: string;
};
type SearchResponse = {
  matches: SearchMatch[];
  failed?: true;
  partial?: 'addressesFailed' | 'roadsFailed';
};
type LocationState = 'locating' | 'error' | null;
type AddressPoint = [number, number];

/**
 * Returns unique address suggestions from Adressevælger.
 * @param text - The trimmed query
 * @param signal - Cancels obsolete requests
 * @returns The first five distinct suggestions
 */
async function findAddresses(
  text: string,
  signal: AbortSignal,
): Promise<SearchMatch[]> {
  const results = await searchAddresses(text, signal);
  const matches = new Map<string, SearchMatch>();
  for (const { id, title, searchText } of results) {
    const addressId = searchText ? undefined : id;
    matches.set(addressId ?? title, { addressId, label: title });
    if (matches.size === suggestionLimit) break;
  }
  return [...matches.values()];
}

/**
 * Searches for addresses and roads in the map toolbar.
 * @param props - Handlers for address coordinates and road selections
 * @returns The expandable search control
 */
export function MapAddressSearch({
  onLocate,
  onRoad,
}: {
  onRoad?: (road: RoadSearchResult) => void;
  onLocate: (point: AddressPoint) => void;
}) {
  const { t } = useTranslation();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const locationRequest = useRef<AbortController>(null);
  const [expanded, setExpanded] = useState(false);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [search, setSearch] = useState({ text: '', delay: searchDelay });
  const [response, setResponse] = useState<SearchResponse | null>(null);
  const [locationState, setLocationState] = useState<LocationState>(null);
  const [locatedAddress, setLocatedAddress] = useState('');
  const query = search.text.trim();
  const canSearch = query.length >= minQueryLength || (!!onRoad && !!query);
  const locating = locationState === 'locating';
  const showSuggestions = expanded && suggestionsOpen && canSearch && !locating;

  useEffect(() => () => locationRequest.current?.abort(), []);

  useEffect(() => {
    if (expanded) {
      inputRef.current?.focus({ preventScroll: true });
    } else if (restoreFocus.current) {
      restoreFocus.current = false;
      buttonRef.current?.focus({ preventScroll: true });
    }
  }, [expanded]);

  useEffect(() => {
    if (!showSuggestions) return;

    const request = new AbortController();
    const timer = window.setTimeout(async () => {
      const [addresses, roads] = await Promise.allSettled([
        query.length >= minQueryLength
          ? findAddresses(query, request.signal)
          : [],
        onRoad ? roadSearchService.search(query, request.signal) : [],
      ]);
      if (request.signal.aborted) return;
      const matches: SearchMatch[] =
        addresses.status === 'fulfilled' ? addresses.value : [];
      if (roads.status === 'fulfilled') {
        for (const road of roads.value) {
          const label = isRoadSearchResult(road)
            ? t('permit.map.search.highlightRoad', {
                road: road.roadName,
                postalCode: road.postalCode,
                city: road.city,
              })
            : `${road.roadName} – ${t('mapStep.showPostalDistricts')}`;
          matches.push({ road, label });
        }
      }
      const failed =
        !matches.length &&
        (addresses.status === 'rejected' || roads.status === 'rejected');
      const partial =
        addresses.status === 'rejected'
          ? 'addressesFailed'
          : roads.status === 'rejected'
            ? 'roadsFailed'
            : undefined;
      setResponse(failed ? { matches, failed: true } : { matches, partial });
    }, search.delay);

    return () => {
      window.clearTimeout(timer);
      request.abort();
    };
  }, [query, search, showSuggestions, onRoad, t]);

  /**
   * Collapses the search, cancels the address lookup, and optionally restores button focus.
   * @param returnFocus - Whether to focus the search button
   * @returns Nothing
   */
  function closeSearch(returnFocus = false) {
    if (!expanded) return;
    restoreFocus.current = returnFocus;
    locationRequest.current?.abort();
    setLocationState(null);
    setSuggestionsOpen(false);
    setExpanded(false);
  }

  /**
   * Clears stale results and schedules suggestions for the new search text.
   * @param text - The new query
   * @param delay - Milliseconds before searching
   * @returns Nothing
   */
  function updateSearch(text: string, delay: number) {
    setLocatedAddress('');
    setLocationState(null);
    setResponse(null);
    setSearch({ text, delay });
    setSuggestionsOpen(true);
  }

  /**
   * Runs an eligible search immediately when the form is submitted.
   * @param event - The form submission
   * @returns Nothing
   */
  function submitSearch(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (canSearch && !locating) {
      updateSearch(search.text, 0);
      inputRef.current?.focus();
    }
  }

  /**
   * Refines a suggestion, highlights a road or locates an address.
   * @param options - The selected suggestion
   * @returns A promise that resolves after selection
   */
  async function selectMatch({
    addressId,
    label,
    road,
  }: SearchMatch): Promise<void> {
    if (road) {
      if (!isRoadSearchResult(road)) {
        updateSearch(road.roadName, 0);
        inputRef.current?.focus();
        return;
      }
      onRoad?.(road);
      setSearch({
        text: `${road.roadName} ${road.postalCode}`,
        delay: searchDelay,
      });
      setResponse(null);
      setLocatedAddress('');
      closeSearch(true);
      return;
    }
    setSuggestionsOpen(false);
    if (!addressId) {
      setSearch({ text: label, delay: searchDelay });
      setResponse(null);
      inputRef.current?.focus();
      return;
    }
    if (locating) return;

    const request = new AbortController();
    locationRequest.current = request;
    setLocationState('locating');

    try {
      const address = await lookupAddressDetails(addressId, request.signal);
      if (!address.coordinates) throw new Error('Address location is missing');
      const [x, y] = address.coordinates;
      if (request.signal.aborted) return;

      onLocate([x, y]);
      setSearch({ text: label, delay: searchDelay });
      setResponse(null);
      setLocatedAddress(label);
      closeSearch(true);
    } catch {
      if (!request.signal.aborted) setLocationState('error');
    }
  }

  return (
    <ClickAwayListener onClickAway={() => closeSearch()}>
      <Box
        aria-label={t('permit.map.search.title')}
        component="form"
        onKeyDown={(event) => {
          if (expanded && event.key === 'Escape' && !event.defaultPrevented) {
            event.preventDefault();
            event.stopPropagation();
            closeSearch(true);
          }
        }}
        onSubmit={submitSearch}
        role="search"
        sx={{
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          minWidth: 0,
          width: expanded ? 340 : 40,
          bgcolor: 'background.paper',
          borderRadius: 5,
          boxShadow: expanded ? 1 : 0,
          '&:has(.MuiInputBase-input:focus-visible)': {
            outline: '2px solid',
            outlineColor: 'text.primary',
            outlineOffset: 2,
          },
          transition: (theme) =>
            theme.transitions.create('width', { duration: 220 }),
          '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
        }}
      >
        <SearchField
          expanded={expanded}
          includeRoads={Boolean(onRoad)}
          inputId={inputId}
          inputRef={inputRef}
          locating={locating}
          onClose={() => setSuggestionsOpen(false)}
          onInput={(text) => updateSearch(text, searchDelay)}
          onOpen={() => {
            if (!locating) setLocationState(null);
            setSuggestionsOpen(true);
          }}
          onSelect={selectMatch}
          response={response}
          showSuggestions={showSuggestions}
          text={search.text}
        />
        <IconButton
          aria-controls={expanded ? undefined : inputId}
          aria-expanded={expanded ? undefined : false}
          aria-label={
            expanded
              ? t('permit.map.search.submit')
              : t('permit.map.search.title')
          }
          color="primary"
          disabled={expanded && (!canSearch || locating)}
          onClick={(event) => {
            if (!expanded) {
              event.preventDefault();
              setExpanded(true);
            }
          }}
          ref={buttonRef}
          sx={{ flex: '0 0 40px', width: 40, height: 40 }}
          title={
            expanded
              ? t('permit.map.search.submit')
              : t('permit.map.search.title')
          }
          type={expanded ? 'submit' : 'button'}
        >
          <SearchIcon />
        </IconButton>
        <SearchStatus
          expanded={expanded}
          locatedAddress={locatedAddress}
          locationState={locationState}
          response={response}
          showSuggestions={showSuggestions}
        />
      </Box>
    </ClickAwayListener>
  );
}

type SearchFieldProps = {
  expanded: boolean;
  includeRoads: boolean;
  inputId: string;
  inputRef: Ref<HTMLInputElement>;
  locating: boolean;
  onClose: () => void;
  onInput: (text: string) => void;
  onOpen: () => void;
  onSelect: (match: SearchMatch) => Promise<void>;
  response: SearchResponse | null;
  showSuggestions: boolean;
  text: string;
};

/**
 * Renders the map search input and its address and road suggestions.
 * @param props - The field state and suggestion handlers
 * @returns The controlled autocomplete field
 */
function SearchField({
  expanded,
  includeRoads,
  inputId,
  inputRef,
  locating,
  onClose,
  onInput,
  onOpen,
  onSelect,
  response,
  showSuggestions,
  text,
}: SearchFieldProps) {
  const { t } = useTranslation();
  const fieldLabel = t(
    includeRoads
      ? 'permit.map.search.roadOrAddress'
      : 'permit.map.search.address',
  );

  return (
    <Box
      inert={!expanded}
      sx={{
        flex: 1,
        minWidth: 0,
        visibility: expanded ? 'visible' : 'hidden',
      }}
    >
      <Autocomplete<SearchMatch>
        clearOnBlur={false}
        disablePortal
        filterOptions={(options) => options}
        forcePopupIcon={false}
        getOptionKey={(match) =>
          match.road?.id ?? match.addressId ?? match.label
        }
        getOptionLabel={(match) => match.label}
        id={inputId}
        inputValue={text}
        loading={showSuggestions && !response}
        loadingText={t('permit.map.search.searching')}
        noOptionsText={t(
          response?.failed
            ? 'permit.map.search.error'
            : 'permit.map.search.noResults',
        )}
        onChange={(_, match) => {
          if (match) void onSelect(match);
        }}
        onClose={(_, reason) => {
          if (reason !== 'selectOption') onClose();
        }}
        onInputChange={(_, text, reason) => {
          if (reason === 'input') onInput(text);
        }}
        onOpen={onOpen}
        open={showSuggestions}
        options={response?.matches ?? []}
        readOnly={locating}
        renderInput={(params) => (
          <TextField
            {...params}
            inputRef={inputRef}
            placeholder={fieldLabel}
            slotProps={{
              ...params.slotProps,
              input: { ...params.slotProps.input, disableUnderline: true },
              htmlInput: {
                ...params.slotProps.htmlInput,
                'aria-label': fieldLabel,
                maxLength: maxQueryLength,
              },
            }}
            sx={{ px: 1.5 }}
            variant="standard"
          />
        )}
        slotProps={{
          paper: {
            sx: {
              '&::before': {
                display: 'block',
                px: 2,
                color: 'error.dark',
                content: response?.partial
                  ? JSON.stringify(t(`permit.map.search.${response.partial}`))
                  : 'none',
              },
            },
          },
          listbox: { sx: { maxHeight: 'min(260px, 45dvh)' } },
        }}
        value={null}
      />
    </Box>
  );
}

type SearchStatusProps = {
  expanded: boolean;
  locatedAddress: string;
  locationState: LocationState;
  response: SearchResponse | null;
  showSuggestions: boolean;
};

/**
 * Displays address lookup feedback and announces search updates.
 * @param props - The current suggestions and address lookup state
 * @returns The visible lookup message and live status region
 */
function SearchStatus({
  expanded,
  locatedAddress,
  locationState,
  response,
  showSuggestions,
}: SearchStatusProps) {
  const { t } = useTranslation();
  const locating = locationState === 'locating';

  return (
    <>
      {expanded && locationState && (
        <Paper
          sx={{
            position: 'absolute',
            top: 'calc(100% + 4px)',
            insetInline: 0,
            p: 1,
          }}
        >
          <Typography variant="body2">
            {locating
              ? t('permit.map.search.locating')
              : t('permit.map.search.error')}
          </Typography>
        </Paper>
      )}
      <Box role="status" sx={visuallyHidden}>
        {showSuggestions &&
          response?.partial &&
          t(`permit.map.search.${response.partial}`)}
        {showSuggestions && !response && t('permit.map.search.searching')}
        {showSuggestions && response?.failed && t('permit.map.search.error')}
        {showSuggestions &&
          response &&
          !response.failed &&
          (response.matches.length
            ? t('permit.map.search.chooseResult')
            : t('permit.map.search.noResults'))}
        {locating && t('permit.map.search.locating')}
        {locationState === 'error' && t('permit.map.search.error')}
        {locatedAddress &&
          t('permit.map.search.positioned', { address: locatedAddress })}
      </Box>
    </>
  );
}
