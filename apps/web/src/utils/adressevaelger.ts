type SearchResult = {
  type: string;
  id?: string;
  titel?: string;
  vejnavn?: string;
  husnummer?: string;
  postnr?: string;
  postdistrikt?: string;
};

/** Requests JSON from the Adressevælger house-number API and rejects unsuccessful responses. */
export async function getAddressData<T>(
  path: string,
  params: URLSearchParams,
  signal: AbortSignal,
) {
  const url = new URL(path, 'https://adressevaelger.dk/husnumre/');
  // Klimadatastyrelsen publishes this shared value for Adressevælger.
  params.set('token', 'adressevaelger123');
  url.search = params.toString();
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error('Address request failed');
  return (await response.json()) as T;
}

/** Searches Adressevælger for addresses or named roads with postal districts. */
export async function searchAddresses(
  text: string,
  signal: AbortSignal,
  { limit = 5, roadsOnly = false } = {},
) {
  const params = new URLSearchParams({ tekst: text, maksimum: String(limit) });
  if (roadsOnly) params.set('maal', 'navngivenvejpostnummer');

  const data = await getAddressData<{ status: string; fund: SearchResult[] }>(
    'soeg',
    params,
    signal,
  );
  if (data.status !== 'ok' || !Array.isArray(data.fund)) {
    throw new Error('Invalid address search response');
  }
  return data.fund;
}
