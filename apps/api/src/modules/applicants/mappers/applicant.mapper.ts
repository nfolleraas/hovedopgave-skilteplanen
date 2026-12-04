import type {
  PendingRegistration,
  Prisma,
} from '../../../generated/prisma/client.js';
import type { CreateAddressDto } from '../../address/dto/create-address.dto.js';
import { toAddressCreateInput } from '../../address/mappers/address.mapper.js';
import type { CreateApplicantDto } from '../dto/create-applicant.dto.js';

/**
 * Normalizes applicant address values before matching or persistence.
 * @param address - Validated registration address
 * @returns Address fields in their canonical representation
 */
export function normalizeApplicantAddress(
  address: CreateAddressDto,
): CreateAddressDto {
  return {
    street: address.street.trim().normalize('NFC').replace(/ +/g, ' '),
    houseNumber: address.houseNumber.trim().toUpperCase(),
    postalCode: address.postalCode.trim(),
    city: address.city.trim().normalize('NFC').replace(/ +/g, ' '),
  };
}

/**
 * Maps validated registration fields and a resolved address to Prisma data.
 * @param dto - Validated registration fields
 * @param address - Normalized address used when no match was found
 * @param existingAddress - Reusable address identifier or null
 * @param registration - Verified MitID identity for the new applicant.
 * @returns The applicant and address persistence input
 */
export function toApplicantCreateInput(
  dto: CreateApplicantDto,
  address: CreateAddressDto,
  existingAddress: { uuid: string } | null,
  registration: Pick<
    PendingRegistration,
    'applicantType' | 'cvrNumber' | 'externalIdentityKey'
  >,
): Prisma.ApplicantCreateInput {
  return {
    name: dto.name.trim(),
    type: registration.applicantType,
    phoneNumber: dto.phoneNumber,
    email: dto.email.trim().toLowerCase(),
    cvrNumber: registration.cvrNumber,
    mitIdKey:
      registration.applicantType === 'Private'
        ? registration.externalIdentityKey
        : null,
    address: existingAddress
      ? { connect: existingAddress }
      : { create: toAddressCreateInput(address) },
  };
}
