/**
 * Runs validation only for supplied patch fields.
 * @param _object - Incoming profile.
 * @param value - Field being checked.
 * @returns Whether the field is present.
 */
export function isProvided(_object: unknown, value: unknown): boolean {
  return value !== undefined;
}
