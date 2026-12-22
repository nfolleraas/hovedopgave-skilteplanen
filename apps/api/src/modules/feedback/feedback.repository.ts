import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { Status } from '../../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';

export const reviewApplicationInclude = {
  applicant: { select: { name: true } },
  municipality: { select: { name: true } },
  roadUsePermit: { include: { materials: { orderBy: { uuid: 'asc' } } } },
  areas: {
    include: { areaDetail: true, areaSize: true },
    orderBy: { uuid: 'asc' },
  },
  actors: {
    include: { address: true, contactPersons: true },
    orderBy: { name: 'asc' },
  },
  trafficCalmingMeasures: { orderBy: { type: 'asc' } },
  documents: { orderBy: { date: 'asc' } },
  feedbacks: {
    include: { caseWorker: { select: { name: true } } },
    orderBy: [{ createdAt: 'asc' }, { uuid: 'asc' }],
  },
} as const satisfies Prisma.ApplicationInclude;

export type ReviewApplication = Prisma.ApplicationGetPayload<{
  include: typeof reviewApplicationInclude;
}>;

/** A comment that is ready to be stored. */
export interface NewFeedback {
  category: string;
  itemId: string | null;
  message: string;
}

export interface FeedbackBatch {
  caseNumber: string;
  employeeNumber: string;
  comments: NewFeedback[];
  scope: Prisma.ApplicationWhereInput;
}

/**
 * Checks, inside the write transaction, that the feedback may be sent. It
 * throws to cancel the write.
 */
export type FeedbackCheck = (application: ReviewApplication) => void;

@Injectable()
export class FeedbackRepository {
  /**
   * Creates the repository for feedback data access.
   * @param prisma - Prisma client used for database queries
   */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Gets a submitted application with its feedback. Throws Prisma's not-found
   * error if it does not exist, is outside the caller's scope or is still the
   * applicant's own draft.
   * @param caseNumber - The case number of the application
   * @param scope - The caller's application access filter
   * @returns The application with its relations
   */
  async getSubmittedApplication(
    caseNumber: string,
    scope: Prisma.ApplicationWhereInput,
  ): Promise<ReviewApplication> {
    return await findSubmittedApplication(this.prisma, caseNumber, scope);
  }

  /**
   * Stores the comments, sends the application back to the applicant, logs it
   * and notifies the applicant in one transaction, so either all or none of it
   * is saved.
   * @param batch - The application, the caseworker and the comments
   * @param check - Runs on the locked application before anything is saved
   * @returns The application with its new status and all of its feedback
   */
  async send(
    { caseNumber, employeeNumber, comments, scope }: FeedbackBatch,
    check: FeedbackCheck,
  ): Promise<ReviewApplication> {
    return await this.prisma.$transaction(async (tx) => {
      // Other writes to the application lock or update the same row, so the
      // status and the items read here stay valid until the feedback is saved.
      await tx.$queryRaw`
        SELECT 1 FROM "Application" WHERE "caseNumber" = ${caseNumber} FOR UPDATE
      `;
      const application = await findSubmittedApplication(tx, caseNumber, scope);
      check(application);

      await tx.feedback.createMany({
        data: comments.map((comment) => ({
          ...comment,
          applicationId: caseNumber,
          caseWorkerId: employeeNumber,
        })),
      });
      await tx.application.update({
        where: { caseNumber },
        data: { status: Status.ChangeRequired },
      });
      const { applicantId } = application;
      await tx.auditLog.create({
        data: {
          action: 'application.feedbackSent',
          actorEmployeeNumber: employeeNumber,
          targetApplicantId: applicantId,
          details: { caseNumber, commentCount: comments.length },
        },
      });
      if (applicantId) {
        const notification = {
          date: new Date(),
          isRead: false,
          message: `Du har fået feedback på ansøgningen "${application.title}".`,
        };
        // The schema only has room for one notification per applicant, so a new
        // one replaces the old.
        await tx.notification.upsert({
          where: { applicantId },
          create: { ...notification, applicantId },
          update: notification,
        });
      }

      return await findSubmittedApplication(tx, caseNumber, scope);
    });
  }
}

/**
 * Reads a submitted application with everything the caseworker sees. Throws
 * Prisma's not-found error if it does not exist, is outside the scope or is
 * still a draft.
 * @param client - The Prisma client or the transaction to read with
 * @param caseNumber - The case number of the application
 * @param scope - The caller's application access filter
 * @returns The application with its relations
 */
async function findSubmittedApplication(
  client: Pick<Prisma.TransactionClient, 'application'>,
  caseNumber: string,
  scope: Prisma.ApplicationWhereInput,
): Promise<ReviewApplication> {
  return await client.application.findFirstOrThrow({
    where: { AND: [scope, { caseNumber, status: { not: Status.Draft } }] },
    include: reviewApplicationInclude,
  });
}
