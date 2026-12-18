import { Injectable } from '@nestjs/common';
import type { Application, Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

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
}
