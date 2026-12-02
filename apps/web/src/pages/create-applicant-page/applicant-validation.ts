/**
 * Checks the phone and CVR number format used by the applicant form.
 *
 * @param value - Phone or CVR number entered in the form.
 * @returns Whether the value has exactly eight digits.
 */
export function isEightDigits(value: string): boolean {
  return /^\d{8}$/.test(value);
}
