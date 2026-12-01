import { findAddresses } from '../utils/adressevaelger.js';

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
  const matches = await findAddresses(text, signal);
  return matches.map(({ addressId, label }) => ({
    id: addressId ?? label,
    titel: label,
    type: addressId ? 'husnummer' : 'navngivenvejpostnummer',
  }));
}
