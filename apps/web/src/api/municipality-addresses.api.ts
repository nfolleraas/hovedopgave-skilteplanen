import { searchAddresses as searchSharedAddresses } from './addresses.api.js';

export interface AddressOption {
  id: string;
  titel: string;
  type: 'husnummer' | 'navngivenvejpostnummer';
}

export type AddressSuggestion = AddressOption;

/**
 * Adapts the shared browser lookup to the municipality address field.
 *
 * @param text - Address or street name entered in the field.
 * @param signal - Cancels the lookup when the search text changes.
 * @returns Unique address and street suggestions for the field.
 */
export async function searchAddresses(
  text: string,
  signal: AbortSignal,
): Promise<AddressOption[]> {
  const matches = await searchSharedAddresses(text, signal);
  const options = new Map<string, AddressOption>();
  for (const { id, title, searchText } of matches) {
    options.set(id, {
      id,
      titel: title,
      type: searchText ? 'navngivenvejpostnummer' : 'husnummer',
    });
    if (options.size === 5) break;
  }
  return [...options.values()];
}
