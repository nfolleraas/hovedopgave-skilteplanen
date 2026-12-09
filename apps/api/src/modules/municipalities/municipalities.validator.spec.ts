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

/**
 * Groups the municipality update validation tests.
 * @returns Nothing
 */
function describeMunicipalityValidation(): void {
  /**
   * Checks that an update can omit the municipality name.
   * @returns Nothing
   */
  function verifyAddressAndContactWithoutName(): void {
    const { email, phoneNumber, address } = validMunicipality;

    expect(
      /**
       * Validates the required contact and address fields.
       * @returns The validated update
       */
      () =>
        validateUpdateMunicipality({
          email,
          phoneNumber,
          address,
          expected: { email, phoneNumber, address },
        }),
    ).not.toThrow();
  }

  it(
    'accepterer adresse og kontaktoplysninger uden navn',
    verifyAddressAndContactWithoutName,
  );

  /**
   * Checks that supported email syntax includes plus signs and subdomains.
   * @returns Nothing
   */
  function verifyPlusAddressAndSubdomain(): void {
    expect(
      /**
       * Validates an email address with a plus sign and a subdomain.
       * @returns The validated update
       */
      () =>
        validateUpdateMunicipality({
          ...validMunicipality,
          email: 'kontakt+test@post.example.dk',
          expected: validMunicipality,
        }),
    ).not.toThrow();
  }

  it(
    'accepterer en e-mail med plus og et underdomæne',
    verifyPlusAddressAndSubdomain,
  );

  it.each([
    'kontakt😊@example.dk',
    'kontakt@example',
    'kontakt@-example.dk',
    'kontakt@example..dk',
  ])(
    'afviser e-mailadressen %s',
    /**
     * Checks that the validator rejects the supplied email address.
     * @param email - The email address under test
     * @returns Nothing
     */
    (email) => {
      expect(
        /**
         * Runs validation with the invalid email address.
         * @returns The validated update if validation succeeds
         */
        () =>
          validateUpdateMunicipality({
            email,
            expected: { email: validMunicipality.email },
          }),
      ).toThrow(
        expect.objectContaining({
          response: expect.objectContaining({ code: 'invalidEmail' }),
        }),
      );
    },
  );

  /**
   * Checks that the validator rejects malformed email input.
   * @returns Nothing
   */
  function verifyInvalidEmail(): void {
    expect(
      /**
       * Runs validation with a malformed email address.
       * @returns The validated update if validation succeeds
       */
      () =>
        validateUpdateMunicipality({
          email: 'ugyldig-email',
          expected: { email: validMunicipality.email },
        }),
    ).toThrow(
      expect.objectContaining({
        response: expect.objectContaining({ code: 'invalidEmail' }),
      }),
    );
  }

  it('afviser ugyldig email', verifyInvalidEmail);

  /**
   * Checks that the validator rejects a seven-digit phone number.
   * @returns Nothing
   */
  function verifyShortPhoneNumber(): void {
    expect(
      /**
       * Runs validation with a short phone number.
       * @returns The validated update if validation succeeds
       */
      () =>
        validateUpdateMunicipality({
          phoneNumber: '1234567',
          expected: { phoneNumber: validMunicipality.phoneNumber },
        }),
    ).toThrow(
      expect.objectContaining({
        response: expect.objectContaining({ code: 'invalidPhoneNumber' }),
      }),
    );
  }

  it('afviser telefonnummer med 7 cifre', verifyShortPhoneNumber);

  /**
   * Checks that a contact-only update can omit the address.
   * @returns Nothing
   */
  function verifyContactOnlyUpdate(): void {
    expect(
      /**
       * Validates an update containing only the email address.
       * @returns The validated update if validation succeeds
       */
      () =>
        validateUpdateMunicipality({
          email: validMunicipality.email,
          expected: { email: validMunicipality.email },
        }),
    ).not.toThrow();
  }

  it('accepterer kontaktændringer uden adresse', verifyContactOnlyUpdate);
}

describe('validateUpdateMunicipality', describeMunicipalityValidation);
