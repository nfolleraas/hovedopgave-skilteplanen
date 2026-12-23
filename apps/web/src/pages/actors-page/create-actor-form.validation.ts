import { CompanyLookupError, lookupCompany } from '../../api/companies.api.js';
import { reportError } from '../../lib/report-error.js';
import {
  type ActorFeedback,
  ActorRole,
  type ActorSubmission,
  actorRoles,
  type CreateActorErrors,
  type CreateActorValues,
} from './actor.types.js';

export const eightDigitPattern = /^\d{8}$/;
export const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Validates required actor details while allowing an empty department.
 * @param values - The actor form values
 * @returns Validation errors keyed by field
 */
export function validateCreateActor(
  values: CreateActorValues,
): CreateActorErrors {
  const errors: CreateActorErrors = {};
  const required: Exclude<keyof CreateActorValues, 'address' | 'addressId'>[] =
    ['role', 'name', 'phoneNumber', 'email'];
  if (values.role !== ActorRole.Private) {
    required.push('cvrNumber');
  }
  for (const field of required) {
    if (!values[field].trim()) errors[field] = 'actors.form.required';
  }
  if (!values.role || !actorRoles.includes(values.role))
    errors.role = 'actors.form.roleRequired';
  if (
    !values.addressId ||
    !values.address ||
    Object.values(values.address).some((part) => !part.trim())
  ) {
    errors.address = 'actors.form.addressRequired';
  }
  const digitFields: ('phoneNumber' | 'cvrNumber')[] = ['phoneNumber'];
  if (values.role !== ActorRole.Private) digitFields.push('cvrNumber');
  for (const field of digitFields) {
    if (values[field].trim() && !eightDigitPattern.test(values[field].trim())) {
      errors[field] = 'actors.form.eightDigits';
    }
  }
  if (values.email.trim() && !emailPattern.test(values.email.trim())) {
    errors.email = 'actors.form.invalidEmail';
  }
  return errors;
}

/**
 * Checks that the business actor’s CVR number can be verified.
 * @param values - The actor role and CVR number
 * @returns The verification error, if any
 */
export async function validateActorCvr(
  values: Pick<CreateActorValues, 'role' | 'cvrNumber'>,
): Promise<ActorFeedback | undefined> {
  if (values.role === ActorRole.Private) return undefined;
  const cvrNumber = values.cvrNumber.trim();
  if (!eightDigitPattern.test(cvrNumber)) return 'actors.form.eightDigits';
  try {
    await lookupCompany(cvrNumber);
    return undefined;
  } catch (error: unknown) {
    if (error instanceof CompanyLookupError) {
      return { messageKey: error.translationKey };
    }
    reportError('Actor CVR verification failed', error);
    return 'actors.form.cvrVerificationFailed';
  }
}

/**
 * Converts validated actor values to the save payload.
 * @param values - The validated actor form values
 * @returns The normalized actor submission
 */
export function toActorSubmission(values: CreateActorValues): ActorSubmission {
  if (!values.role || !actorRoles.includes(values.role)) {
    throw new Error('Vælg en rolle.');
  }
  if (
    !values.addressId ||
    !values.address ||
    Object.values(values.address).some((part) => !part.trim())
  ) {
    throw new Error('Vælg en adresse fra søgeresultaterne.');
  }
  return {
    role: values.role,
    name: values.name.trim(),
    phoneNumber: values.phoneNumber.trim(),
    email: values.email.trim(),
    address: {
      street: values.address.street.trim(),
      houseNumber: values.address.houseNumber.trim(),
      postalCode: values.address.postalCode.trim(),
      city: values.address.city.trim(),
    },
    ...(values.role !== ActorRole.Private
      ? {
          cvrNumber: values.cvrNumber.trim(),
          department: values.department.trim(),
        }
      : {}),
  };
}
