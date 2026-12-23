import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Applicant } from '../../generated/prisma/client.js';
import { AddressService } from '../address/address.service.js';
import type { AssignedApplication } from '../notification-fields.js';
import type { ApplicantNotification } from './applicants.repository.js';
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
   * Lists updates for the current applicant.
   * @param applicantId - Signed-in applicant identifier
   * @returns The applicant's notifications
   */
  notifications(applicantId: string): Promise<ApplicantNotification[]> {
    return this.applicantsRepository.notifications(applicantId);
  }

  /**
   * Resolves the owned case for an update.
   * @param applicantId - Signed-in applicant identifier
   * @param uuid - Notification identifier
   * @returns The applicant's case
   */
  async notificationApplication(
    applicantId: string,
    uuid: string,
  ): Promise<AssignedApplication> {
    const application = await this.applicantsRepository.notificationApplication(
      applicantId,
      uuid,
    );
    if (!application) throw new NotFoundException();
    return application;
  }

  /**
   * Marks an accessible notification as read.
   * @param applicantId - Signed-in applicant identifier
   * @param uuid - Notification identifier
   * @returns Nothing
   */
  async markRead(applicantId: string, uuid: string): Promise<void> {
    if (!(await this.applicantsRepository.markRead(applicantId, uuid)))
      throw new NotFoundException();
  }

  /**
   * Loads the editable fields for an active applicant.
   *
   * @param uuid - Identifier of the applicant to load.
   * @returns The active applicant profile.
   * @throws {NotFoundException} If the applicant is missing or inactive.
   */
  async getProfile(uuid: string): Promise<ApplicantProfile> {
    const profile = await this.applicantsRepository.findActiveProfile(uuid);
    if (!profile) throw new NotFoundException();
    return profile;
  }

  /**
   * Validates and saves profile fields using the applicant's existing type.
   *
   * @param uuid - Signed-in applicant identifier.
   * @param input - Untrusted profile fields to validate.
   * @returns The saved profile fields.
   */
  async updateProfile(
    uuid: string,
    input: UpdateApplicantDto,
  ): Promise<ApplicantProfile> {
    if (
      input.name === undefined &&
      input.email === undefined &&
      input.phoneNumber === undefined
    )
      throw new BadRequestException('No profile fields supplied');
    try {
      const profile = await this.getProfile(uuid);
      const data = {
        name: input.name?.trim(),
        email: input.email?.trim().toLowerCase(),
        phoneNumber: input.phoneNumber?.trim(),
      };
      if (data.name !== undefined)
        this.requireValidNameForType(data.name, profile.type === 'Business');
      if (
        (data.name === undefined || data.name === profile.name) &&
        (data.email === undefined || data.email === profile.email) &&
        (data.phoneNumber === undefined ||
          data.phoneNumber === profile.phoneNumber)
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
