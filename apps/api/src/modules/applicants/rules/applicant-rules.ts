import type { TransformFnParams } from 'class-transformer';

export const applicantPhonePattern = /^[0-9]{8}$/;
export const applicantCvrPattern = /^[0-9]{8}$/;
export const personalNamePattern = /^(?:\p{L}\p{M}*)+(?: +(?:\p{L}\p{M}*)+)*$/u;
export const businessNamePattern =
  /^(?=.*[\p{L}0-9])[\p{L}\p{M}0-9 .,'’&()/-]+$/u;
/**
 * Trims strings without coercing payloads of other types into strings.
 * @param params - The value supplied by class-transformer
 * @returns The trimmed string or the original non-string value
 */
export function trimApplicantField({ value }: TransformFnParams): unknown {
  return typeof value === 'string' ? value.trim() : value;
}
