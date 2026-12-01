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

export interface VerifiedAddress {
  street: string;
  houseNumber: string;
  postalCode: string;
  city: string;
}

/**
 * Builds a direct Adressevælger URL using the configured public browser token.
 * @param path - House-number endpoint path
 * @returns The authenticated address lookup URL
 */
function addressUrl(path: string): URL {
  const token = import.meta.env.VITE_DATAFORSYNINGEN_PUBLISHABLE_TOKEN?.trim();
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
 * Validates a search response and extracts selectable house numbers and
 * suggestions that refine the address search.
 * @param data - Untrusted address search response
 * @returns Selectable house numbers and suggestions that refine the search
 */
export function parseAddressSuggestions(data: unknown): AddressSuggestion[] {
  if (!isObject(data) || data.status !== 'ok' || !Array.isArray(data.fund)) {
    throw new Error('Invalid address search response.');
  }

  return data.fund.flatMap((item: unknown) => {
    if (!isObject(item)) return [];
    if (item.type === 'husnummer') {
      if (!isText(item.id) || !isText(item.titel)) {
        throw new Error('Invalid address suggestion.');
      }
      return [{ id: item.id.trim(), title: item.titel.trim() }];
    }
    if (
      item.type === 'vejnavn' ||
      item.type === 'navngivenvejpostnummer' ||
      item.type === 'navngivenvejpostnummerdel' ||
      item.type === 'vejnavnhusnummer'
    ) {
      if (!isText(item.titel)) {
        throw new Error('Invalid address suggestion.');
      }
      const title = item.titel.trim();
      return [
        {
          id: `${item.type}:${title}`,
          title,
          searchText: title,
        },
      ];
    }
    return [];
  });
}

/**
 * Validates and maps a current, complete house-number lookup response.
 * @param data - Untrusted house-number lookup response
 * @returns The verified address with normalized fields
 */
export function parseAddressLookup(data: unknown): VerifiedAddress {
  if (!isObject(data) || data.status !== 'ok' || !isObject(data.husnummer)) {
    throw new Error('Invalid address lookup response.');
  }

  const address = data.husnummer;
  const postal = address.postnummer;
  if (
    address.status !== '3' ||
    !isText(address.vejnavn) ||
    !isText(address.husnummertekst) ||
    !isObject(postal) ||
    !isText(postal.postnr) ||
    !/^\d{4}$/.test(postal.postnr.trim()) ||
    !isText(postal.navn)
  ) {
    throw new Error('Address is not current or is incomplete.');
  }

  return {
    street: address.vejnavn.trim(),
    houseNumber: address.husnummertekst.trim(),
    postalCode: postal.postnr.trim(),
    city: postal.navn.trim(),
  };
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
  const verified = parseAddressLookup(data);
  if (!isObject(data) || !isObject(data.husnummer)) {
    throw new Error('Invalid address lookup response.');
  }
  const address = data.husnummer;
  const result: AddressDetails = { ...verified };
  if (address.adgangspunkt !== undefined) {
    const point = address.adgangspunkt;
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
  if (address.navngivenvejkommunedel !== undefined) {
    const codes = address.navngivenvejkommunedel;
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
 * @returns Road suggestions without requiring a house number
 */
export async function findRoadSuggestions(
  query: string,
  signal?: AbortSignal,
): Promise<RoadSuggestion[]> {
  const data = await requestAddressData(
    'soeg',
    new URLSearchParams({
      tekst: query,
      maksimum: '200',
      maal: 'navngivenvejpostnummer',
    }),
    signal,
  );
  // Apply the same supported-result validation as the actor search.
  parseAddressSuggestions(data);
  if (!isObject(data) || !Array.isArray(data.fund)) {
    throw new Error('Invalid address search response.');
  }
  const roads = new Map<string, RoadSuggestion>();
  for (const item of data.fund) {
    if (
      !isObject(item) ||
      !['navngivenvejpostnummer', 'husnummer'].includes(String(item.type))
    )
      continue;
    const district =
      item.type === 'husnummer' && isText(item.titel)
        ? item.titel.match(/,\s*(\d{4})\s+([^,]+)$/)
        : undefined;
    const road = isText(item.vejnavn) ? item.vejnavn.trim() : '';
    const postalCode = isText(item.postnr) ? item.postnr.trim() : district?.[1];
    const city = isText(item.postdistrikt)
      ? item.postdistrikt.trim()
      : district?.[2]?.trim();
    if (!road || !postalCode || !/^\d{4}$/.test(postalCode) || !city) continue;
    roads.set(`${road}|${postalCode}`, { road, postalCode, city });
  }
  return [...roads.values()];
}
