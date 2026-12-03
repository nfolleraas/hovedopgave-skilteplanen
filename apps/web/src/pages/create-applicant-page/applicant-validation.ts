import isEmail from 'validator/lib/isEmail.js';
import type { ApplicantErrors } from './applicant-fields.js';

/**
 * Checks the phone and CVR number format used by the applicant form.
 *
 * @param value - Phone or CVR number entered in the form.
 * @returns Whether the value has exactly eight digits.
 */
export function isEightDigits(value: string): boolean {
  return /^\d{8}$/.test(value);
}

interface ApplicantValidationOptions {
  name: string;
  nameValid: boolean;
  email: string;
  phoneNumber: string;
  hasAddress: boolean;
  isBusiness: boolean;
  cvrNumber: string;
  verifiedCvr?: string;
  cvrError?: string;
  translate: (key: string) => string;
}

/**
 * Validates registration fields before an applicant is submitted.
 * @param options - Normalized form values and the translation function
 * @returns The invalid fields and their messages
 */
export function validateApplicantForm(
  options: ApplicantValidationOptions,
): ApplicantErrors {
  const {
    name,
    nameValid,
    email,
    phoneNumber,
    hasAddress,
    isBusiness,
    cvrNumber,
    verifiedCvr,
    cvrError,
    translate: t,
  } = options;
  const errors: ApplicantErrors = {};

  if (!name) {
    errors.name = isBusiness
      ? t('applicantRegistration.errors.businessNameRequired')
      : t('applicantRegistration.errors.privateNameRequired');
  } else if (!nameValid) {
    errors.name = isBusiness
      ? t('applicantRegistration.errors.businessNameInvalid')
      : t('applicantRegistration.errors.privateNameInvalid');
  }
  if (!isEightDigits(phoneNumber)) {
    errors.phoneNumber = t('applicantRegistration.errors.phoneInvalid');
  }
  // Match @IsEmail in the applicant API DTOs, including its ASCII local part.
  if (!isEmail(email, { allow_utf8_local_part: false })) {
    errors.email = t('applicantRegistration.errors.emailInvalid');
  }
  if (!hasAddress) {
    errors.address = t('applicantRegistration.errors.addressRequired');
  }
  if (isBusiness && !isEightDigits(cvrNumber)) {
    errors.cvrNumber = t('applicantRegistration.errors.cvrInvalid');
  } else if (isBusiness && verifiedCvr !== cvrNumber) {
    errors.cvrNumber =
      cvrError ?? t('applicantRegistration.errors.cvrUnconfirmed');
  }
  return errors;
}
