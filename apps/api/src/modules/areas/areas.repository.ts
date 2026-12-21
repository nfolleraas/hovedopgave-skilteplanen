import { Injectable } from '@nestjs/common';
import { Application, Area, Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AreaWithRelations } from './mappers/area.mapper.js';

const areaInclude = { areaDetail: true, areaSize: true } as const;

export type AreaWithApplication = AreaWithRelations & {
  application: Application;
};

export type AreaApplication = Pick<
  Application,
  'caseNumber' | 'type' | 'status'
>;

/**
 * Checks, inside the write transaction, that the areas may still be changed.
 * It throws to cancel the write.
 */
export type AreaChangeCheck = (application: AreaApplication) => void;

/**
 * Checks, inside the delete transaction, that the area may be deleted. It
 * throws to cancel the delete.
 */
export type AreaDeleteCheck = (
  application: AreaApplication,
  areaCount: number,
) => void;

@Injectable()
export class AreasRepository {
  /**
   * Creates the repository for area data access.
   * @param prisma - Prisma client used for database queries
   */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Creates all areas in one transaction, so either all or none are saved.
   * @param caseNumber - The case number of the application
   * @param areas - The areas to create
   * @param check - Runs on the locked application before the areas are saved
   * @returns The created areas with their detail and size records
   */
  async addMany(
    caseNumber: string,
    areas: Prisma.AreaCreateInput[],
    check: AreaChangeCheck,
  ): Promise<AreaWithRelations[]> {
    return await this.prisma.$transaction(async (tx) => {
      check(await lockApplication(tx, caseNumber));
      return this.addInTransaction(tx, areas);
    });
  }

  /**
   * Creates areas and their nested records without opening a separate transaction.
   * @param transaction - The transaction supplied by the coordinating repository
   * @param areas - Validated area creation data
   * @returns The created areas and their detail and size records
   */
  async addInTransaction(
    transaction: Prisma.TransactionClient,
    areas: Prisma.AreaCreateInput[],
  ): Promise<AreaWithRelations[]> {
    const created: AreaWithRelations[] = [];
    for (const area of areas)
      created.push(
        await transaction.area.create({ data: area, include: areaInclude }),
      );
    return created;
  }

  /**
   * Gets all areas for an application, ordered by ID.
   * @param applicationId - The case number of the application
   * @returns The areas with their detail and size records
   */
  async getAllByApplication(
    applicationId: string,
  ): Promise<AreaWithRelations[]> {
    return await this.prisma.area.findMany({
      where: { applicationId },
      include: areaInclude,
      orderBy: { uuid: 'asc' },
    });
  }

  /**
   * Gets one area with its detail, size and application.
   * Throws Prisma's not-found error if the area does not exist.
   * @param uuid - The ID of the area
   * @returns The area with its relations
   */
  async getById(uuid: string): Promise<AreaWithApplication> {
    return await this.prisma.area.findUniqueOrThrow({
      where: { uuid },
      include: { ...areaInclude, application: true },
    });
  }

  /**
   * Updates an area in a transaction that holds the application lock.
   * @param uuid - The ID of the area
   * @param caseNumber - The case number of the area's application
   * @param updatedArea - The fields to change
   * @param check - Runs on the locked application before the area is updated
   * @returns The updated area with its detail and size records
   */
  async update(
    uuid: string,
    caseNumber: string,
    updatedArea: Prisma.AreaUpdateInput,
    check: AreaChangeCheck,
  ): Promise<AreaWithRelations> {
    return await this.prisma.$transaction(async (tx) => {
      check(await lockApplication(tx, caseNumber));
      return await tx.area.update({
        where: { uuid },
        data: updatedArea,
        include: areaInclude,
      });
    });
  }

  /**
   * Deletes the area together with its detail and size records. The check
   * and the area count run under the application lock, so two concurrent
   * deletes cannot both see two areas and remove the last one.
   * @param uuid - The ID of the area
   * @param caseNumber - The case number of the area's application
   * @param check - Runs on the locked application and its area count
   * @returns The deleted area
   */
  async delete(
    uuid: string,
    caseNumber: string,
    check: AreaDeleteCheck,
  ): Promise<Area> {
    return await this.prisma.$transaction(async (tx) => {
      const application = await lockApplication(tx, caseNumber);
      check(
        application,
        await tx.area.count({ where: { applicationId: caseNumber } }),
      );
      // The area holds the foreign keys, so it is deleted first.
      const area = await tx.area.delete({ where: { uuid } });
      if (area.areaDetailId) {
        await tx.areaDetail.delete({ where: { uuid: area.areaDetailId } });
      }
      if (area.areaSizeId) {
        await tx.areaSize.delete({ where: { uuid: area.areaSizeId } });
      }
      return area;
    });
  }

  /**
   * Gets the application fields that decide how areas may be changed.
   * Throws Prisma's not-found error if the application does not exist.
   * @param caseNumber - The case number of the application
   * @returns The case number, type and status of the application
   */
  async getApplication(caseNumber: string): Promise<AreaApplication> {
    return await this.prisma.application.findUniqueOrThrow({
      where: { caseNumber },
      select: { caseNumber: true, type: true, status: true },
    });
  }
}

/**
 * Locks the application row until the transaction ends and reads it. Area
 * writes and the submission of the application update or lock the same row,
 * so they run one at a time and the status read here stays valid.
 * Throws Prisma's not-found error if the application does not exist.
 * @param tx - The transaction client
 * @param caseNumber - The case number of the application
 * @returns The case number, type and status of the application
 */
async function lockApplication(
  tx: Prisma.TransactionClient,
  caseNumber: string,
): Promise<AreaApplication> {
  await tx.$queryRaw`
    SELECT 1 FROM "Application" WHERE "caseNumber" = ${caseNumber} FOR UPDATE
  `;
  return await tx.application.findUniqueOrThrow({
    where: { caseNumber },
    select: { caseNumber: true, type: true, status: true },
  });
}
