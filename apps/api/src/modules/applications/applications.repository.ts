import { Injectable } from '@nestjs/common';
import type { Application, Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export type ApplicationSummary = Pick<
  Application,
  'caseNumber' | 'title' | 'type' | 'status' | 'createdAt'
>;

const applicationDetailSelect = {
  caseNumber: true,
  applicantId: true,
  type: true,
  status: true,
  title: true,
  roadPermitDraft: true,
  trafficChanges: true,
  accessWays: true,
  municipality: { select: { name: true } },
  roadUsePermit: {
    select: {
      isEvent: true,
      usage: true,
      startDate: true,
      endDate: true,
      materials: {
        select: {
          uuid: true,
          type: true,
          amount: true,
          description: true,
        },
      },
    },
  },
  areas: {
    orderBy: { uuid: 'asc' },
    include: { areaDetail: true, areaSize: true },
  },
  trafficCalmingMeasures: {
    orderBy: { id: 'asc' },
    select: {
      type: true,
      protectionLevel: true,
      scope: true,
      description: true,
    },
  },
} satisfies Prisma.ApplicationSelect;

type ApplicationDetailRecord = Prisma.ApplicationGetPayload<{
  select: typeof applicationDetailSelect;
}>;

@Injectable()
export class ApplicationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: Prisma.ApplicationCreateInput): Promise<Application> {
    return this.prisma.application.create({ data });
  }

  update(
    caseNumber: string,
    data: Prisma.ApplicationUpdateInput,
  ): Promise<Application> {
    return this.prisma.application.update({ where: { caseNumber }, data });
  }

  delete(caseNumber: string): Promise<Application> {
    return this.prisma.application.delete({ where: { caseNumber } });
  }

  /**
   * Removes inactive drafts and their dependent records atomically.
   * @param cutoff - Latest activity time eligible for deletion
   * @returns The number of expired drafts deleted
   */
  async deleteExpiredDrafts(cutoff: Date): Promise<number> {
    return await this.prisma.$transaction(
      /**
       * Locks eligible drafts before removing dependent records.
       * @param transaction - The cleanup transaction
       * @returns The number of drafts deleted
       */
      async (transaction) => {
        const drafts = await transaction.$queryRaw<{ caseNumber: string }[]>`
          SELECT "caseNumber" FROM "Application"
          WHERE "status" = 'Draft' AND "updatedAt" <= ${cutoff}
          ORDER BY "caseNumber"
          FOR UPDATE SKIP LOCKED
        `;
        if (!drafts.length) return 0;

        const caseNumbers: string[] = [];
        for (const draft of drafts) caseNumbers.push(draft.caseNumber);
        const applicationId = { in: caseNumbers };
        const areas = await transaction.area.findMany({
          where: { applicationId },
          select: { areaDetailId: true, areaSizeId: true },
        });
        await transaction.area.deleteMany({ where: { applicationId } });
        for (const area of areas) {
          if (area.areaDetailId)
            await transaction.areaDetail.delete({
              where: { uuid: area.areaDetailId },
            });
          if (area.areaSizeId)
            await transaction.areaSize.delete({
              where: { uuid: area.areaSizeId },
            });
        }
        await transaction.contactPerson.deleteMany({
          where: { applicationId },
        });
        await transaction.feedback.deleteMany({ where: { applicationId } });
        await transaction.trafficCalmingMeasure.deleteMany({
          where: { applicationId },
        });
        await transaction.material.deleteMany({
          where: { roadUsePermitId: applicationId },
        });
        await transaction.cableTask.deleteMany({
          where: { excavationPermitId: applicationId },
        });
        const result = await transaction.application.deleteMany({
          where: { caseNumber: applicationId },
        });
        return result.count;
      },
    );
  }

  get(caseNumber: string): Promise<Application | null> {
    return this.prisma.application.findUnique({ where: { caseNumber } });
  }

  getAll(): Promise<Application[]> {
    return this.prisma.application.findMany();
  }

  /**
   * Loads current caseworker membership from persistence.
   * @param employeeNumber - The authenticated employee identity
   * @returns The current municipality or null
   */
  findCaseworker(
    employeeNumber: string,
  ): Promise<{ municipalityId: number } | null> {
    return this.prisma.caseWorker.findUnique({
      where: { employeeNumber },
      select: { municipalityId: true },
    });
  }

  /**
   * Looks up an active applicant identity.
   * @param uuid - The authenticated applicant identity
   * @returns The active identity or null
   */
  findActiveApplicant(uuid: string): Promise<{ uuid: string } | null> {
    return this.prisma.applicant.findFirst({
      where: { uuid, isActive: true },
      select: { uuid: true },
    });
  }

  /**
   * Lists summaries within the service-resolved access scope.
   * @param where - The service-resolved access scope
   * @returns Authorized application summaries
   */
  list(where: Prisma.ApplicationWhereInput): Promise<ApplicationSummary[]> {
    return this.prisma.application.findMany({
      where,
      select: {
        caseNumber: true,
        title: true,
        type: true,
        status: true,
        createdAt: true,
      },
    });
  }

  /**
   * Loads only the fields needed for the case detail within an explicit access scope.
   * @param where - The service-resolved access scope
   * @param caseNumber - The requested case number
   * @returns The matching application or null
   */
  detail(
    where: Prisma.ApplicationWhereInput,
    caseNumber: string,
  ): Promise<ApplicationDetailRecord | null> {
    return this.prisma.application.findFirst({
      where: { AND: [where, { caseNumber }] },
      select: applicationDetailSelect,
    });
  }
}
