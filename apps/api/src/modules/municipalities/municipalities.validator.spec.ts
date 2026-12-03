import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { validateUpdateMunicipality } from './municipalities.validator.js';

const validMunicipality = {
  id: 1,
  name: 'Odense Kommune',
  region: 'Syddanmark',
  email: 'kontakt@odense.dk',
  phoneNumber: '12345678',
  address: {
    street: 'Flakhaven',
    houseNumber: '2',
    postalCode: '5000',
    city: 'Odense C',
  },
};

describe('validateUpdateMunicipality', () => {
  it('accepterer adresse og kontaktoplysninger uden navn', () => {
    const { email, phoneNumber, address } = validMunicipality;

    expect(() =>
      validateUpdateMunicipality({ email, phoneNumber, address }),
    ).not.toThrow();
  });

  it('accepterer en e-mail med plus og et underdomæne', () => {
    expect(() =>
      validateUpdateMunicipality({
        ...validMunicipality,
        email: 'kontakt+test@post.example.dk',
      }),
    ).not.toThrow();
  });

  it.each([
    'kontakt😊@example.dk',
    'kontakt@example',
    'kontakt@-example.dk',
    'kontakt@example..dk',
  ])('afviser e-mailadressen %s', (email) => {
    expect(() =>
      validateUpdateMunicipality({ ...validMunicipality, email }),
    ).toThrow(BadRequestException);
  });

  it('afviser ugyldig email', () => {
    expect(() =>
      validateUpdateMunicipality({
        ...validMunicipality,
        email: 'ugyldig-email',
      }),
    ).toThrow(BadRequestException);
  });

  it('afviser telefonnummer med 7 cifre', () => {
    expect(() =>
      validateUpdateMunicipality({
        ...validMunicipality,
        phoneNumber: '1234567',
      }),
    ).toThrow(BadRequestException);
  });

  it('afviser manglende adresse', () => {
    expect(() =>
      validateUpdateMunicipality({
        ...validMunicipality,
        address: undefined,
      }),
    ).toThrow(BadRequestException);
  });
});
