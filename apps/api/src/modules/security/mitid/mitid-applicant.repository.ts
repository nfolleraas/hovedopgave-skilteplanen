import { Injectable } from '@nestjs/common';
import type {
  PendingRegistration,
  Prisma,
} from '../../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';

export type ApplicantLoginRecord = {
  uuid: string;
  isActive: boolean;
};

@Injectable()
export class MitidApplicantRepository {
  /**
   * Creates the MitID applicant lookup repository.
   * @param prisma - The database client used by this repository only.
   */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Finds the private applicant linked to a stable MitID person identity.
   * @param mitidKey - The verified MitID UUID normalized by the provider adapter.
   * @returns The applicant session data, or null when no private applicant matches.
   */
  findPrivateByMitidKey(
    mitidKey: string,
  ): Promise<ApplicantLoginRecord | null> {
    return this.prisma.applicant.findFirst({
      where: { type: 'Private', mitIdKey: mitidKey },
      select: { uuid: true, isActive: true },
    });
  }

  /**
   * Reads the verified CVR without consuming an active business registration.
   * @param uuid - Pending registration ID from the onboarding token.
   * @returns The verified CVR, or null when registration is unavailable.
   */
  async findPendingBusinessCvr(uuid: string): Promise<string | null> {
    const registration = await this.prisma.pendingRegistration.findUnique({
      where: {
        uuid,
        provider: 'SIGNICAT',
        applicantType: 'Business',
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { cvrNumber: true },
    });
    return registration?.cvrNumber ?? null;
  }

  /**
   * Persists the verified identity for an applicant who needs to register.
   * @param data - Verified identity and onboarding expiry.
   * @returns The persisted pending registration.
   */
  createPendingRegistration(
    data: Prisma.PendingRegistrationCreateInput,
  ): Promise<PendingRegistration> {
    return this.prisma.pendingRegistration.create({ data });
  }

  // TODO: Move into applicant repository. This does not belong here.
  // Will be replaced when merged with implemented applicant module
  /**
   * Finds the shared business applicant identified by a verified organization CVR.
   * @param cvrNumber - The eight-digit CVR normalized by the provider adapter.
   * @returns The applicant session data, or null when no business applicant matches.
   */
  findBusinessByCvr(cvrNumber: string): Promise<ApplicantLoginRecord | null> {
    return this.prisma.applicant.findFirst({
      where: { type: 'Business', cvrNumber },
      select: { uuid: true, isActive: true },
    });
  }
}
