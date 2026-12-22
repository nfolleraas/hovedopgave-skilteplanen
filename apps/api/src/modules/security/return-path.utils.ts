import { BadRequestException } from '@nestjs/common';

/**
 * Accepts only application-local return paths to prevent open redirects.
 * @param value - The untrusted return-path query value.
 * @returns A validated local path, or null when the value is absent.
 * @throws BadRequestException when the value is external, malformed, or too long.
 */
export function validateReturnPath(value: unknown): string | null {
  if (value === undefined) {
    return null;
  }

  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    value.length > 2_048 ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.includes('\\')
  ) {
    throw new BadRequestException('Invalid return path.');
  }

  return value;
}
