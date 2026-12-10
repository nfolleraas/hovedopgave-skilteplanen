import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Applicant } from '../../generated/prisma/client.js';
import { AddressService } from '../address/address.service.js';
import { ApplicantsRepository } from './applicants.repository.js';
import type { ApplicantProfile } from './dto/applicant-profile.dto.js';
import type { CreateApplicantDto } from './dto/create-applicant.dto.js';
import type { UpdateApplicantDto } from './dto/update-applicant.dto.js';
import {
  normalizeApplicantAddress,
  toApplicantCreateInput,
} from './mappers/applicant.mapper.js';
import {
  isApplicantUniqueConflict,
  mapApplicantError,
} from './mappers/applicant-error.mapper.js';
import { personalNamePattern } from './rules/applicant-rules.js';

@Injectable()
export class ApplicantsService {
  private readonly logger = new Logger(ApplicantsService.name);

  /**
   * Creates the service with its applicant persistence dependency.
   *
   * @param applicantsRepository - Repository for applicant reads and writes.
   * @param addressService - Service for reusable applicant addresses.
   */
  constructor(
    private readonly applicantsRepository: ApplicantsRepository,
    private readonly addressService: AddressService,
  ) {}

  /**
   * Resolves the configured applicant UUID in development mode.
   *
   * @returns The configured applicant UUID.
   * @throws {NotFoundException} If the development profile is unavailable.
   */
  private getProfileApplicantId(): string {
    // TODO: Use the signed-in applicant once feature-login is merged.
    const uuid = process.env.DEV_PROFILE_APPLICANT_ID?.trim();
    if (process.env.NODE_ENV !== 'development' || !uuid) {
      throw new NotFoundException();
    }
    return uuid;
  }

  /**
   * Loads the editable fields for an active applicant.
   *
   * @param uuid - Identifier of the applicant to load.
   * @returns The active applicant profile.
   * @throws {NotFoundException} If the applicant is missing or inactive.
   */
  private async findProfile(uuid: string): Promise<ApplicantProfile> {
    const profile = await this.applicantsRepository.findActiveProfile(uuid);
    if (!profile) throw new NotFoundException();
    return profile;
  }

  /**
   * Loads the configured development applicant's profile.
   *
   * @returns The editable fields of the active applicant.
   */
  getProfile(): Promise<ApplicantProfile> {
    return this.findProfile(this.getProfileApplicantId());
  }

  /**
   * Validates and saves profile fields using the applicant's existing type.
   *
   * @param input - Untrusted profile fields to validate.
   * @returns The saved profile fields.
   */
  async updateProfile(input: UpdateApplicantDto): Promise<ApplicantProfile> {
    const uuid = this.getProfileApplicantId();
    try {
      const profile = await this.findProfile(uuid);
      const data = {
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        phoneNumber: input.phoneNumber.trim(),
      };
      this.requireValidNameForType(data.name, profile.type === 'Business');
      if (
        data.name === profile.name &&
        data.email === profile.email &&
        data.phoneNumber === profile.phoneNumber
      ) {
        return profile;
      }
      return await this.applicantsRepository.updateActiveProfile(
        uuid,
        profile.type,
        data,
      );
    } catch (error: unknown) {
      mapApplicantError(error, 'update');
    }
  }

  /**
   * Enforces the private name rule using the applicant's actual type.
   * @param name - Name already validated against the shared name format
   * @param isBusiness - Whether the applicant is a business
   * @returns Nothing when the name is valid for the applicant type
   */
  private requireValidNameForType(name: string, isBusiness: boolean): void {
    if (!isBusiness && !personalNamePattern.test(name)) {
      throw new BadRequestException({
        message: 'Private names may contain only letters and spaces',
        fields: ['name'],
      });
    }
  }

  /**
   * Normalizes the registration and saves it when the applicant is new.
   * @param data - Validated applicant and address fields.
   * @param registrationId - The pending registration ID from the onboarding token.
   * @returns The created applicant, or undefined for a duplicate registration
   */
  async createApplicant(
    data: CreateApplicantDto,
    registrationId: string,
  ): Promise<Applicant | undefined> {
    this.requireValidNameForType(data.name.trim(), data.type === 'business');

    const address = normalizeApplicantAddress(data.address);

    try {
      return await this.applicantsRepository.withRegistrationTransaction(
        /**
         * Consumes the verified registration and creates its applicant atomically.
         * @param transaction - The open registration transaction.
         * @returns The authenticated applicant created by the transaction.
         */
        async (transaction) => {
          const registration =
            await this.applicantsRepository.consumePendingRegistration(
              registrationId,
              transaction,
            );
          if (!registration) {
            throw new UnauthorizedException('Registration is unavailable.');
          }

          const isBusiness = data.type === 'business';
          if (
            isBusiness
              ? registration.applicantType !== 'Business' ||
                !registration.cvrNumber ||
                registration.cvrNumber !== data.cvrNumber
              : registration.applicantType !== 'Private' ||
                !registration.externalIdentityKey
          ) {
            throw new BadRequestException(
              'Applicant type or CVR does not match the verified MitID identity.',
            );
          }

          const existingAddress =
            await this.addressService.findMatchingForApplicant(
              address,
              transaction,
            );
          return this.applicantsRepository.createApplicant(
            toApplicantCreateInput(
              data,
              address,
              existingAddress,
              registration,
            ),
            transaction,
          );
        },
      );
    } catch (error: unknown) {
      // Registration acknowledges known and new applicants identically.
      if (isApplicantUniqueConflict(error)) {
        this.logger.log(
          'Applicant registration received for an existing profile.',
        );
        return undefined;
      }
      mapApplicantError(error, 'create');
    }
  }
}
