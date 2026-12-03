import { getDataforsyningenToken } from '../config/env.js';

export interface AddressSuggestion {
  id: string;
  title: string;
  searchText?: string;
}

export interface AddressDetails extends VerifiedAddress {
  coordinates?: [number, number];
  roadCodes?: { municipality: string; road: string };
}

export interface RoadSuggestion {
  road: string;
  postalCode: string;
  city: string;
}

/** A road name without a postal district; searching for it narrows results. */
export interface RoadNameSuggestion {
  road: string;
}

export interface VerifiedAddress {
  street: string;
  houseNumber: string;
  postalCode: string;
  city: string;
}

interface AddressSearchResult {
  type: string;
  suggestion: AddressSuggestion;
  source: Record<string, unknown>;
}

/**
 * Builds a direct Adressevælger URL using the configured public browser token.
 * @param path - House-number endpoint path
 * @returns The authenticated address lookup URL
 */
function addressUrl(path: string): URL {
  const token = getDataforsyningenToken();
  if (!token) throw new Error('Address search is not configured.');
  const url = new URL(path, 'https://adressevaelger.dk/husnumre/');
  url.searchParams.set('token', token);
  return url;
}

/**
 * Narrows an unknown value to a non-null object for response parsing.
 * @param value - Response value to check
 * @returns Whether the value is a non-null object that is not an array
 */
function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Requires nonempty text before accepting an address field.
 * @param value - Address field to check
 * @returns Whether the value is a string containing non-whitespace text
 */
function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Limits address requests to ten seconds while preserving caller cancellation.
 * @param signal - Optional caller cancellation signal
 * @returns A signal that aborts on timeout or caller cancellation
 */
function requestSignal(signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(10_000);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

/**
 * Requests Adressevælger JSON with shared configuration and timeout handling.
 * @param path - House-number endpoint path
 * @param params - Endpoint query parameters
 * @param signal - Optional caller cancellation
 * @returns Untrusted JSON for endpoint-specific validation
 */
async function requestAddressData(
  path: string,
  params: URLSearchParams,
  signal?: AbortSignal,
): Promise<unknown> {
  const url = addressUrl(path);
  for (const [key, value] of params) url.searchParams.set(key, value);
  const response = await fetch(url.toString(), {
    signal: requestSignal(signal),
  });
  if (!response.ok) {
    throw new Error(
      path === 'soeg' ? 'Address search failed.' : 'Address lookup failed.',
    );
  }
  return response.json();
}

/**
 * Validates shared search fields and retains the source for road parsing.
 * @param data - Untrusted address search response
 * @returns Validated results with mapped suggestions and source fields
 * @throws If the response or any suggestion is invalid or unsupported
 */
function parseAddressSearchResults(data: unknown): AddressSearchResult[] {
  if (!isObject(data) || data.status !== 'ok' || !Array.isArray(data.fund)) {
    throw new Error('Invalid address search response.');
  }

  return data.fund.map((item: unknown) => {
    if (!isObject(item) || !isText(item.titel)) {
      throw new Error('Invalid address suggestion.');
    }
    const title = item.titel.trim();
    if (item.type === 'husnummer') {
      if (!isText(item.id)) {
        throw new Error('Invalid address suggestion.');
      }
      return {
        type: item.type,
        suggestion: { id: item.id.trim(), title },
        source: item,
      };
    }
    if (
      item.type === 'vejnavn' ||
      item.type === 'navngivenvejpostnummer' ||
      item.type === 'navngivenvejpostnummerdel' ||
      item.type === 'vejnavnhusnummer'
    ) {
      return {
        type: item.type,
        suggestion: { id: `${item.type}:${title}`, title, searchText: title },
        source: item,
      };
    }
    throw new Error('Unsupported address suggestion type.');
  });
}

/**
 * Maps validated search results to selectable addresses and refinements.
 * @param data - Untrusted address search response
 * @returns Suggestions, rejecting the entire response if any result is invalid
 */
export function parseAddressSuggestions(data: unknown): AddressSuggestion[] {
  return parseAddressSearchResults(data).map((result) => result.suggestion);
}

/**
 * Validates a house-number response and retains its optional metadata.
 * @param data - Untrusted house-number lookup response
 * @returns The house-number object and normalized verified address
 */
function parseHouseNumber(data: unknown): {
  houseNumber: Record<string, unknown>;
  verified: VerifiedAddress;
} {
  if (!isObject(data) || data.status !== 'ok' || !isObject(data.husnummer)) {
    throw new Error('Invalid address lookup response.');
  }

  const houseNumber = data.husnummer;
  const postal = houseNumber.postnummer;
  if (
    houseNumber.status !== '3' ||
    !isText(houseNumber.vejnavn) ||
    !isText(houseNumber.husnummertekst) ||
    !isObject(postal) ||
    !isText(postal.postnr) ||
    !/^\d{4}$/.test(postal.postnr.trim()) ||
    !isText(postal.navn)
  ) {
    throw new Error('Address is not current or is incomplete.');
  }

  return {
    houseNumber,
    verified: {
      street: houseNumber.vejnavn.trim(),
      houseNumber: houseNumber.husnummertekst.trim(),
      postalCode: postal.postnr.trim(),
      city: postal.navn.trim(),
    },
  };
}

/**
 * Validates and maps a current, complete house-number lookup response.
 * @param data - Untrusted house-number lookup response
 * @returns The verified address with normalized fields
 */
export function parseAddressLookup(data: unknown): VerifiedAddress {
  return parseHouseNumber(data).verified;
}

/**
 * Fetches up to ten address suggestions for the supplied search text.
 * @param query - Address search text
 * @param signal - Optional signal to cancel the request
 * @returns Up to ten address suggestions
 */
export async function searchAddresses(
  query: string,
  signal?: AbortSignal,
): Promise<AddressSuggestion[]> {
  return parseAddressSuggestions(
    await requestAddressData(
      'soeg',
      new URLSearchParams({ tekst: query, maksimum: '10' }),
      signal,
    ),
  );
}

/**
 * Resolves an ID to a current, complete address for contact forms.
 * @param id - House-number ID
 * @param signal - Optional caller cancellation
 * @returns Verified address fields
 */
export async function lookupAddress(
  id: string,
  signal?: AbortSignal,
): Promise<VerifiedAddress> {
  return parseAddressLookup(
    await requestAddressData(
      encodeURIComponent(id),
      new URLSearchParams(),
      signal,
    ),
  );
}

/**
 * Validates an address and any supplied map coordinates and road codes.
 * @param data - Untrusted house-number response
 * @returns Verified address with optional map metadata
 */
export function parseAddressDetails(data: unknown): AddressDetails {
  const { houseNumber, verified } = parseHouseNumber(data);
  const result: AddressDetails = { ...verified };
  if (houseNumber.adgangspunkt !== undefined) {
    const point = houseNumber.adgangspunkt;
    const geometry = isObject(point) ? point.geometri : undefined;
    const coordinates = isObject(geometry) ? geometry.coordinates : undefined;
    if (
      !Array.isArray(coordinates) ||
      coordinates.length < 2 ||
      !Number.isFinite(coordinates[0]) ||
      !Number.isFinite(coordinates[1])
    ) {
      throw new Error('Invalid address coordinates.');
    }
    result.coordinates = [coordinates[0], coordinates[1]];
  }
  if (houseNumber.navngivenvejkommunedel !== undefined) {
    const codes = houseNumber.navngivenvejkommunedel;
    if (!isObject(codes) || !isText(codes.kommune) || !isText(codes.vejkode)) {
      throw new Error('Invalid address road codes.');
    }
    result.roadCodes = {
      municipality: codes.kommune.trim(),
      road: codes.vejkode.trim(),
    };
  }
  return result;
}

/**
 * Resolves an address using actor validation, including map metadata.
 * @param id - House-number ID
 * @param signal - Optional caller cancellation
 * @returns Verified address and available map metadata
 */
export async function lookupAddressDetails(
  id: string,
  signal?: AbortSignal,
): Promise<AddressDetails> {
  return parseAddressDetails(
    await requestAddressData(
      encodeURIComponent(id),
      new URLSearchParams(),
      signal,
    ),
  );
}

/**
 * Finds unique roads and postal districts for a permit location.
 * @param query - Road search text
 * @param signal - Optional caller cancellation
 * @returns Roads with postal districts, and road names for broad searches
 * @throws If any result is unsupported or lacks valid road and district fields
 */
export async function findRoadSuggestions(
  query: string,
  signal?: AbortSignal,
): Promise<(RoadSuggestion | RoadNameSuggestion)[]> {
  const data = await requestAddressData(
    'soeg',
    new URLSearchParams({
      tekst: query,
      maksimum: '200',
      maal: 'navngivenvejpostnummer',
    }),
    signal,
  );
  const results = parseAddressSearchResults(data);
  const roads = new Map<string, RoadSuggestion | RoadNameSuggestion>();
  for (const { type, suggestion, source: item } of results) {
    // Broad searches return road names first, even when the target is a road
    // in a postal district. They have no postal district of their own.
    if (type === 'vejnavn') {
      roads.set(suggestion.title, { road: suggestion.title });
      continue;
    }
    if (type !== 'navngivenvejpostnummer' && type !== 'husnummer') {
      throw new Error('Unsupported road suggestion type.');
    }
    const district =
      type === 'husnummer'
        ? suggestion.title.match(/,\s*(\d{4})\s+([^,]+)$/)
        : undefined;
    const road = isText(item.vejnavn) ? item.vejnavn.trim() : '';
    const postalCode = isText(item.postnr) ? item.postnr.trim() : district?.[1];
    const city = isText(item.postdistrikt)
      ? item.postdistrikt.trim()
      : district?.[2]?.trim();
    if (!road || !postalCode || !/^\d{4}$/.test(postalCode) || !city) {
      throw new Error('Invalid road suggestion.');
    }
    roads.set(`${road}|${postalCode}`, { road, postalCode, city });
  }
  return [...roads.values()];
}
