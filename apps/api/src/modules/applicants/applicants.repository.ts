import { Injectable } from '@nestjs/common';
import type {
  Applicant,
  PendingRegistration,
  Prisma,
} from '../../generated/prisma/client.js';
import {
  type AssignedApplication,
  detailFields,
  notificationFields,
} from '../notification-fields.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ApplicantProfile } from './dto/applicant-profile.dto.js';

const applicantFields = {
  ...notificationFields,
  message: true,
  rejectionReason: true,
  feedback: { select: { category: true, message: true } },
} satisfies Prisma.NotificationSelect;
export type ApplicantNotification = Prisma.NotificationGetPayload<{
  select: typeof applicantFields;
}>;

/**
 * Requires both the original recipient and current owner to be the active applicant.
 * @param applicantId - Server-selected applicant
 * @returns The filter for list, details and read operations
 */
function recipient(applicantId: string): Prisma.NotificationWhereInput {
  return {
    applicantId,
    // Older databases may still contain separate change requests.
    message: { not: 'ChangeRequired' },
    applicant: { isActive: true },
    application: { applicantId },
  };
}

const profileFields = {
  name: true,
  type: true,
  email: true,
  phoneNumber: true,
  cvrNumber: true,
} satisfies Prisma.ApplicantSelect;

@Injectable()
export class ApplicantsRepository {
  /**
   * Creates a repository for applicant persistence.
   *
   * @param prisma - Database client used for queries and transactions.
   */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Lists the applicant's case updates in reverse chronological order.
   * @param applicantId - Active applicant
   * @returns Accessible notifications
   */
  notifications(applicantId: string): Promise<ApplicantNotification[]> {
    return this.prisma.notification.findMany({
      where: recipient(applicantId),
      select: applicantFields,
      orderBy: [{ date: 'desc' }, { uuid: 'desc' }],
    });
  }

  /**
   * Loads the application linked to an accessible notification.
   * @param applicantId - Active applicant
   * @param uuid - Notification identifier
   * @returns The owned application or null
   */
  async notificationApplication(
    applicantId: string,
    uuid: string,
  ): Promise<AssignedApplication | null> {
    const item = await this.prisma.notification.findFirst({
      where: { ...recipient(applicantId), uuid },
      select: { application: { select: detailFields } },
    });
    return item?.application ?? null;
  }

  /**
   * Records an open without changing another recipient's notifications.
   * @param applicantId - Active applicant
   * @param uuid - Notification identifier
   * @returns Whether the notification was accessible
   */
  async markRead(applicantId: string, uuid: string): Promise<boolean> {
    const result = await this.prisma.notification.updateMany({
      where: { ...recipient(applicantId), uuid },
      data: { isRead: true },
    });
    return result.count === 1;
  }

  /**
   * Selects editable profile fields for an active applicant.
   *
   * @param uuid - Identifier of the applicant to look up.
   * @returns The selected fields, or null if the applicant is unavailable.
   */
  findActiveProfile(uuid: string): Promise<ApplicantProfile | null> {
    return this.prisma.applicant.findUnique({
      where: { uuid, isActive: true },
      select: profileFields,
    });
  }

  /**
   * Updates the profile and writes its audit entry in one transaction.
   *
   * @param uuid - Identifier of the active applicant.
   * @param type - Existing applicant type required for the update.
   * @param data - Validated profile fields to persist.
   * @returns The saved profile fields.
   */
  updateActiveProfile(
    uuid: string,
    type: Applicant['type'],
    data: Partial<Pick<Applicant, 'name' | 'email' | 'phoneNumber'>>,
  ): Promise<ApplicantProfile> {
    return this.prisma.$transaction(async (tx) => {
      const profile = await tx.applicant.update({
        where: { uuid, type, isActive: true },
        data,
        select: profileFields,
      });
      await tx.auditLog.create({
        data: {
          action: 'applicant.updated',
          actorApplicantId: uuid,
          targetApplicantId: uuid,
          details: {
            actorSource: 'authenticatedApplicant',
            applicantName: profile.name,
            type: profile.type,
          },
        },
      });
      return profile;
    });
  }

  /**
   * Opens a transaction shared by address matching and registration writes.
   * @param run - Operations that use the same transaction client
   * @returns The result of the committed registration transaction
   */
  withRegistrationTransaction<T>(
    run: (transaction: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(run, { isolationLevel: 'ReadCommitted' });
  }

  /**
   * Claims an unexpired registration inside the applicant creation transaction.
   * @param uuid - The pending registration identifier from the onboarding token.
   * @param transaction - Open registration transaction.
   * @returns The claimed registration, or null if it is unavailable.
   */
  async consumePendingRegistration(
    uuid: string,
    transaction: Prisma.TransactionClient,
  ): Promise<PendingRegistration | null> {
    const now = new Date();
    const result = await transaction.pendingRegistration.updateMany({
      where: {
        uuid,
        provider: 'SIGNICAT',
        consumedAt: null,
        expiresAt: { gt: now },
      },
      data: { consumedAt: now },
    });

    if (result.count === 0) return null;
    return transaction.pendingRegistration.findUniqueOrThrow({
      where: { uuid },
    });
  }

  /**
   * Saves a new applicant and its audit entry.
   * @param data - Prepared applicant and address persistence input
   * @param transaction - Open registration transaction
   * @returns The created applicant
   */
  async createApplicant(
    data: Prisma.ApplicantCreateInput,
    transaction: Prisma.TransactionClient,
  ): Promise<Applicant> {
    const applicant = await transaction.applicant.create({ data });
    await transaction.auditLog.create({
      data: {
        action: 'applicant.created',
        targetApplicantId: applicant.uuid,
        details: { applicantName: applicant.name, type: applicant.type },
      },
    });
    return applicant;
  }
}
