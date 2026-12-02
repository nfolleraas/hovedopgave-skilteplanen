import { describe, expect, it } from 'vitest';
import { isEightDigits } from './applicant-validation.js';

describe('isEightDigits', () => {
  it('accepts an 8-digit value', () => {
    expect(isEightDigits('12345678')).toBe(true);
  });

  it('rejects values that are not exactly 8 digits', () => {
    expect(isEightDigits('')).toBe(false);
    expect(isEightDigits('1234')).toBe(false);
    expect(isEightDigits('123456789')).toBe(false);
    expect(isEightDigits('12 345678')).toBe(false);
    expect(isEightDigits('abcdefgh')).toBe(false);
  });
});
