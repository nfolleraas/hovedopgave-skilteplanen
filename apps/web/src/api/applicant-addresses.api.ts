import { requestAddressData } from './addresses.api.js';

export interface AddressOption {
  id: string;
  titel: string;
  type: 'adresse' | 'husnummer' | 'navngivenvejpostnummer';
}

export type AddressSuggestion = AddressOption;

/**
 * Adapts shared Adressevælger results to the applicant form.
 *
 * @param text - Text to search for.
 * @param signal - Signal used to cancel the search.
 * @returns Unique road and house-number options.
 */
export async function searchAddresses(
  text: string,
  signal: AbortSignal,
): Promise<AddressOption[]> {
  const data = await requestAddressData(
    'soeg',
    new URLSearchParams({ tekst: text, maksimum: '5' }),
    signal,
  );
  if (
    typeof data !== 'object' ||
    data === null ||
    !('status' in data) ||
    data.status !== 'ok' ||
    !('fund' in data) ||
    !Array.isArray(data.fund)
  ) {
    throw new Error('Invalid address search response.');
  }
  const options = new Map<string, AddressOption>();

  const results: unknown[] = data.fund;
  for (const result of results) {
    if (
      typeof result !== 'object' ||
      result === null ||
      !('titel' in result) ||
      typeof result.titel !== 'string' ||
      !result.titel ||
      !('type' in result)
    ) {
      continue;
    }
    const { titel, type } = result;
    const id = 'id' in result && typeof result.id === 'string' ? result.id : '';
    if (type === 'navngivenvejpostnummer') {
      const key = id || titel;
      options.set(key, { id: key, titel, type });
    } else if (type === 'husnummer' && id) {
      options.set(id, { id, titel, type });
    }
  }

  return [...options.values()];
}
