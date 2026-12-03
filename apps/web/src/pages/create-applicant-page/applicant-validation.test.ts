import { describe, expect, it } from 'vitest';
import {
  isEightDigits,
  validateApplicantForm,
} from './applicant-validation.js';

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

describe('validateApplicantForm', () => {
  const valid = {
    name: 'Eksempel A/S',
    nameValid: true,
    email: 'kontakt+test@example.dk',
    phoneNumber: '12345678',
    hasAddress: true,
    isBusiness: true,
    cvrNumber: '12345678',
    verifiedCvr: '12345678',
    translate: (key: string) => key,
  };

  it('accepts a verified business registration with a plus-addressed email', () => {
    expect(validateApplicantForm(valid)).toEqual({});
  });

  it('reports an invalid email, missing address and unverified CVR', () => {
    expect(
      validateApplicantForm({
        ...valid,
        email: 'for..navn@example.dk',
        hasAddress: false,
        verifiedCvr: undefined,
      }),
    ).toEqual({
      email: 'applicantRegistration.errors.emailInvalid',
      address: 'applicantRegistration.errors.addressRequired',
      cvrNumber: 'applicantRegistration.errors.cvrUnconfirmed',
    });
  });

  it('does not require a CVR for a private applicant', () => {
    expect(
      validateApplicantForm({ ...valid, isBusiness: false, cvrNumber: '' }),
    ).toEqual({});
  });
});
