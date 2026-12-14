import { BadRequestException, HttpStatus } from '@nestjs/common';
import { CreateMunicipalityDto } from './dto/create-municipality.dto.js';
import { UpdateMunicipalityDto } from './dto/update-municipality.dto.js';

const municipalityRegions = new Set([
  'Region Hovedstaden',
  'Region Sjælland',
  'Region Syddanmark',
  'Region Midtjylland',
  'Region Nordjylland',
]);

type MunicipalityValidationCode =
  | 'invalidName'
  | 'invalidRegion'
  | 'invalidEmail'
  | 'invalidPhoneNumber'
  | 'invalidAddress'
  | 'invalidPostalCode';

// Match the browser email field and require a multi-label domain.
const emailPattern =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

/**
 * Includes a stable code so clients can translate validation messages.
 * @param code - The stable code for the invalid field
 * @param message - The error message returned by the API
 * @returns The validation exception
 */
function validationError(
  code: MunicipalityValidationCode,
  message: string,
): BadRequestException {
  return new BadRequestException({
    statusCode: HttpStatus.BAD_REQUEST,
    error: 'Bad Request',
    message,
    code,
  });
}

/**
 * Checks that the input is an object before the validator reads its fields.
 * @param value - The input to inspect
 * @returns Whether the input is a non-null object
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Accepts a string with at least one non-whitespace character.
 * @param value - The input to inspect
 * @returns Whether the input contains non-whitespace text
 */
function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Requires a municipality name made of letters separated by spaces.
 * @param data - The submitted municipality
 * @returns Nothing
 */
function validateName(data: unknown): asserts data is Record<string, unknown> {
  if (!isRecord(data) || !hasText(data.name)) {
    throw validationError('invalidName', 'Kommunens navn skal udfyldes');
  }

  if (!/^(?:\p{L}\p{M}*)+(?: +(?:\p{L}\p{M}*)+)*$/u.test(data.name)) {
    throw validationError(
      'invalidName',
      'Kommunens navn må kun indeholde bogstaver og mellemrum mellem ord',
    );
  }
}

/**
 * Checks the email format and requires a phone number with eight digits.
 * @param data - The contact fields to validate
 * @returns Nothing
 * @throws BadRequestException if either contact field is invalid.
 */
function validateContact(data: Record<string, unknown>): void {
  if (
    data.email !== undefined &&
    (typeof data.email !== 'string' || !emailPattern.test(data.email))
  ) {
    throw validationError('invalidEmail', 'Ugyldig e-mailadresse');
  }

  if (
    data.phoneNumber !== undefined &&
    (typeof data.phoneNumber !== 'string' || !/^\d{8}$/.test(data.phoneNumber))
  ) {
    throw validationError(
      'invalidPhoneNumber',
      'Telefonnummer skal bestå af 8 cifre',
    );
  }
}

/**
 * Checks the street, house number, postal code, and city. Uses the caller’s
 * error message for missing fields and a separate message for an invalid
 * postal code format.
 * @param address - The submitted address
 * @param missingAddressMessage - The message for missing address fields
 * @returns Nothing
 */
function validateAddress(
  address: unknown,
  missingAddressMessage: string,
): void {
  if (
    !isRecord(address) ||
    !hasText(address.street) ||
    !hasText(address.houseNumber) ||
    !hasText(address.postalCode) ||
    !hasText(address.city)
  ) {
    throw validationError('invalidAddress', missingAddressMessage);
  }

  if (!/^\d{4}$/.test(address.postalCode)) {
    throw validationError(
      'invalidPostalCode',
      'Postnummer skal bestå af 4 cifre',
    );
  }
}

/**
 * Validates the name, region, contact details, and address before creation.
 * Successful validation narrows the input type to CreateMunicipalityDto.
 * @param data - The submitted municipality
 * @returns Nothing
 * @throws BadRequestException if any required field is invalid.
 */
export function validateCreateMunicipality(
  data: unknown,
): asserts data is CreateMunicipalityDto {
  validateName(data);

  if (
    typeof data.region !== 'string' ||
    !municipalityRegions.has(data.region)
  ) {
    throw validationError('invalidRegion', 'Vælg en gyldig region');
  }

  if (data.email === undefined) {
    throw validationError('invalidEmail', 'Ugyldig e-mailadresse');
  }
  if (data.phoneNumber === undefined) {
    throw validationError(
      'invalidPhoneNumber',
      'Telefonnummer skal bestå af 8 cifre',
    );
  }
  validateContact(data);
  validateAddress(data.address, 'Kommunens adresse skal udfyldes');
}

/**
 * Validates the contact and address fields supplied in an update.
 * Successful validation narrows the input type to UpdateMunicipalityDto.
 * @param data - The submitted contact details and address
 * @returns Nothing
 * @throws BadRequestException if any required field is invalid.
 */
export function validateUpdateMunicipality(
  data: unknown,
): asserts data is UpdateMunicipalityDto {
  if (!isRecord(data)) {
    throw new BadRequestException('Kommunens oplysninger skal udfyldes');
  }

  validateContact(data);
  if (data.address !== undefined)
    validateAddress(data.address, 'Ugyldig adresse');

  const { expected } = data;
  const hasChanges =
    data.email !== undefined ||
    data.phoneNumber !== undefined ||
    data.address !== undefined;

  if (expected === undefined && !hasChanges) return;

  if (
    !isRecord(expected) ||
    (data.email !== undefined && typeof expected.email !== 'string') ||
    (data.phoneNumber !== undefined &&
      typeof expected.phoneNumber !== 'string') ||
    (data.address !== undefined && expected.address === undefined)
  ) {
    throw new BadRequestException({
      code: 'missingExpected',
      message:
        'Send den oprindelige værdi i expected for hvert felt, du vil opdatere.',
    });
  }

  if (data.address !== undefined) {
    validateAddress(expected.address, 'Den oprindelige adresse mangler');
  }
}
