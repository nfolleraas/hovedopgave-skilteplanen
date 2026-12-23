import type { VerifiedAddress } from './addresses.api.js';

type CompanyLookupErrorKey =
  | 'actors.form.cvrFormat'
  | 'actors.form.companyNotFound'
  | 'actors.form.companyLoadFailed'
  | 'actors.form.companyInvalid';

export class CompanyLookupError extends Error {
  readonly translationKey: CompanyLookupErrorKey;

  constructor(translationKey: CompanyLookupErrorKey) {
    super(translationKey);
    this.translationKey = translationKey;
  }
}

export interface CompanyDetails {
  cvrNumber: string;
  name: string;
  phoneNumber: string;
  email: string;
  address: VerifiedAddress | null;
  addressId: string | null;
}

/**
 * Resolves the MitID sandbox organisation locally during development registration.
 * @param cvrNumber - CVR entered by the business applicant
 * @param signal - Signal to cancel an outdated lookup
 * @returns Sandbox contact details or the public company record
 */
export async function lookupApplicantCompany(
  cvrNumber: string,
  signal: AbortSignal,
): Promise<CompanyDetails> {
  if (import.meta.env.DEV && cvrNumber === '93644300') {
    return {
      cvrNumber,
      name: 'Testorganisation nr. 93644300',
      phoneNumber: '12345678',
      email: `testfirma-${cvrNumber}@example.test`,
      address: null,
      addressId: null,
    };
  }
  return lookupCompany(cvrNumber, signal);
}

/**
 * Looks up an eight-digit CVR number with a ten-second timeout and returns
 * normalized company details.
 * @param cvrNumber - Eight-digit CVR number to look up
 * @param signal - Optional signal to cancel the request
 * @returns Normalized company details with any usable address
 */
export async function lookupCompany(
  cvrNumber: string,
  signal?: AbortSignal,
): Promise<CompanyDetails> {
  if (!/^\d{8}$/.test(cvrNumber)) {
    throw new CompanyLookupError('actors.form.cvrFormat');
  }
  const response = await fetch(`https://apicvr.dk/api/v1/${cvrNumber}`, {
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(10_000)])
      : AbortSignal.timeout(10_000),
  });
  if (response.status === 404) {
    throw new CompanyLookupError('actors.form.companyNotFound');
  }
  if (!response.ok) {
    throw new CompanyLookupError('actors.form.companyLoadFailed');
  }
  return parseCompanyLookup(await response.json(), cvrNumber);
}

/**
 * Narrows an unknown value to a non-null object for response parsing.
 * @param value - Response value to check
 * @returns Whether the value is a non-null object
 */
function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object';
}

/**
 * Trims string values and represents non-string values as empty text.
 * @param value - Response field to normalize
 * @returns Trimmed text, or an empty string for non-string values
 */
function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Validates the company response against the requested CVR number and
 * normalizes contact details and any usable address for the actor form.
 * @param data - Untrusted company lookup response
 * @param cvrNumber - Requested CVR number that the response must match
 * @returns Normalized company details with any usable address
 */
export function parseCompanyLookup(
  data: unknown,
  cvrNumber: string,
): CompanyDetails {
  if (
    !isObject(data) ||
    !['number', 'string'].includes(typeof data.vat) ||
    String(data.vat).padStart(8, '0') !== cvrNumber ||
    !text(data.name)
  ) {
    throw new CompanyLookupError('actors.form.companyInvalid');
  }
  // APICVR supplies one address line including floor/door after a comma.
  // The actor address model stores only street, house number, postal code and city.
  const streetAndNumber = text(data.address).split(',')[0].trim();
  const parts = streetAndNumber.match(
    /^(.+?)\s+(\d+\s*[a-zæøå]?(?:\s*-\s*\d+\s*[a-zæøå]?)?)$/iu,
  );
  const postalCode =
    typeof data.zipcode === 'number'
      ? String(data.zipcode)
      : text(data.zipcode);
  const city = text(data.city);
  const address: VerifiedAddress | null =
    parts && /^\d{4}$/.test(postalCode) && city
      ? {
          street: parts[1].trim(),
          houseNumber: parts[2].replace(/\s/g, ''),
          postalCode,
          city,
        }
      : null;
  return {
    cvrNumber,
    name: text(data.name),
    phoneNumber: text(data.phone)
      .replace(/^(?:\+45|0045)\s*/, '')
      .replace(/\s/g, ''),
    email: text(data.email),
    address,
    // This identifies a CVR-verified selection, not a DAR lookup id.
    addressId: address ? `cvr:${cvrNumber}` : null,
  };
}

export type CompanySuggestion = Pick<CompanyDetails, 'name' | 'cvrNumber'>;

/**
 * Retrieves up to eight matching company names and CVR numbers.
 * @param query - The company name entered by the user
 * @param signal - Cancels an outdated search
 * @returns Unique companies in provider order
 */
export async function searchCompanies(
  query: string,
  signal: AbortSignal,
): Promise<CompanySuggestion[]> {
  const response = await fetch(
    `https://apicvr.dk/api/v1/search/fuzzy/${encodeURIComponent(query.trim())}?limit=8`,
    { signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]) },
  );
  if (!response.ok) throw new Error('Company search failed.');
  const rows: unknown = await response.json();
  if (!Array.isArray(rows)) throw new Error('Invalid company search response.');
  const matches = new Map<string, CompanySuggestion>();
  for (const row of rows) {
    if (!isObject(row)) continue;
    const cvrNumber = String(row.cvr_number);
    const name = text(row.name);
    if (name && /^\d{8}$/.test(cvrNumber))
      matches.set(cvrNumber, { name, cvrNumber });
    if (matches.size === 8) break;
  }
  return [...matches.values()];
}
