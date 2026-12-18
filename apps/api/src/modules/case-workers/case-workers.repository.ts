import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { UpdateCaseWorkerDto } from './dto/update-case-worker.dto.js';

const detailFields = {
  caseNumber: true,
  accessWays: true,
  trafficChanges: true,
  roadUsePermit: {
    select: {
      startDate: true,
      endDate: true,
      usage: true,
      isEvent: true,
      usageDescription: true,
      materials: {
        select: { uuid: true, type: true, amount: true, description: true },
      },
    },
  },
  areas: {
    select: {
      uuid: true,
      roadName: true,
      houseNumberFrom: true,
      houseNumberTo: true,
      postalCode: true,
      city: true,
      alternativeDescription: true,
      areaSize: { select: { areaInSquareMeters: true } },
    },
  },
  contactPersons: {
    select: { uuid: true, name: true, phoneNumber: true, email: true },
  },
  documents: { select: { uuid: true, name: true } },
} satisfies Prisma.ApplicationSelect;

export type AssignedApplication = Prisma.ApplicationGetPayload<{
  select: typeof detailFields;
}>;

const notificationFields = {
  uuid: true,
  date: true,
  isRead: true,
  application: {
    select: {
      caseNumber: true,
      title: true,
      applicantReference: true,
      status: true,
    },
  },
  feedback: { select: { message: true } },
} satisfies Prisma.NotificationSelect;

export type CaseNotification = Prisma.NotificationGetPayload<{
  select: typeof notificationFields;
}>;

/**
 * Restricts notification access to current assignments in the worker's municipality.
 * @param employeeNumber - The server-selected caseworker
 * @param municipalityId - The dashboard municipality
 * @returns The shared read and update filter
 */
function notificationScope(
  employeeNumber: string,
  municipalityId: number,
): Prisma.NotificationWhereInput {
  return {
    caseWorkerId: employeeNumber,
    caseWorker: { municipalityId },
    application: {
      caseWorkerId: employeeNumber,
      OR: [{ municipalityId }, { municipalityId: null }],
    },
  };
}

const publicFields = {
  employeeNumber: true,
  name: true,
  email: true,
  phoneNumber: true,
  isSuperUser: true,
  municipalityId: true,
} satisfies Prisma.CaseWorkerSelect;

export type CaseWorkerDetails = Prisma.CaseWorkerGetPayload<{
  select: typeof publicFields;
}>;

type CreateResult =
  | { caseWorker: CaseWorkerDetails }
  | {
      conflict:
        | 'forbidden'
        | 'email'
        | 'employeeNumber'
        | 'municipalityNotFound'
        | 'superUserExists';
    };

type UpdateResult =
  | { caseWorker: CaseWorkerDetails; changed: boolean }
  | { conflict: 'forbidden' | 'notFound' | 'lastSuperUser' | 'email' };

type DeleteResult =
  | { releasedCases: number }
  | { conflict: 'forbidden' | 'notFound' | 'lastCaseWorker' | 'lastSuperUser' };

/**
 * Locks the municipality before checking the actor’s current permissions.
 * @param tx - The active database transaction
 * @param employeeNumber - The selected caseworker’s employee number
 * @returns The authorized municipality identifier, if any
 */
async function lockActorMunicipality(
  tx: Prisma.TransactionClient,
  employeeNumber: string,
): Promise<number | null> {
  const actor = await tx.caseWorker.findUnique({
    where: { employeeNumber },
    select: { municipalityId: true },
  });
  if (!actor) {
    return null;
  }

  await tx.$executeRaw`SELECT id FROM "Municipality"
    WHERE id = ${actor.municipalityId} FOR NO KEY UPDATE`;
  const authorized = await tx.caseWorker.findFirst({
    where: {
      employeeNumber,
      municipalityId: actor.municipalityId,
      isSuperUser: true,
    },
    select: { municipalityId: true },
  });
  return authorized?.municipalityId ?? null;
}

/**
 * Checks whether a different caseworker uses the email in the municipality.
 * @param tx - The active database transaction holding the municipality lock
 * @param municipalityId - The municipality that owns the caseworkers
 * @param email - The normalized email address to check
 * @param employeeNumber - The caseworker to exclude during an update
 * @returns Whether the email is already used in the municipality
 */
async function isEmailInUse(
  tx: Prisma.TransactionClient,
  municipalityId: number,
  email: string,
  employeeNumber?: string,
): Promise<boolean> {
  const existing = await tx.caseWorker.findFirst({
    where: {
      municipalityId,
      email: { equals: email, mode: 'insensitive' },
      employeeNumber: employeeNumber ? { not: employeeNumber } : undefined,
    },
    select: { employeeNumber: true },
  });
  return existing !== null;
}

@Injectable()
export class CaseWorkersRepository {
  /**
   * Injects the shared Prisma client for caseworker queries.
   * @param prisma - The shared database client
   * @returns Nothing
   */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Loads permit details through a notification still assigned to the worker.
   * @param employeeNumber - The acting worker
   * @param municipalityId - The dashboard municipality
   * @param uuid - The notification identifier
   * @returns The accessible application or null
   */
  async assignedApplication(
    employeeNumber: string,
    municipalityId: number,
    uuid: string,
  ): Promise<AssignedApplication | null> {
    const item = await this.prisma.notification.findFirst({
      where: { ...notificationScope(employeeNumber, municipalityId), uuid },
      select: { application: { select: detailFields } },
    });
    return item?.application ?? null;
  }

  /**
   * Lists notifications for cases still assigned to the acting worker.
   * @param employeeNumber - The server-selected caseworker
   * @param municipalityId - The dashboard municipality
   * @returns Notifications with their case and optional incoming message
   */
  async notifications(
    employeeNumber: string,
    municipalityId: number,
  ): Promise<CaseNotification[]> {
    return this.prisma.notification.findMany({
      where: notificationScope(employeeNumber, municipalityId),
      select: notificationFields,
      orderBy: [{ date: 'desc' }, { uuid: 'desc' }],
    });
  }

  /**
   * Marks only an accessible notification as read, including repeat opens.
   * @param employeeNumber - The server-selected caseworker
   * @param municipalityId - The dashboard municipality
   * @param uuid - The opened notification
   * @returns Whether the notification was accessible
   */
  async markRead(
    employeeNumber: string,
    municipalityId: number,
    uuid: string,
  ): Promise<boolean> {
    const result = await this.prisma.notification.updateMany({
      where: { ...notificationScope(employeeNumber, municipalityId), uuid },
      data: { isRead: true },
    });
    return result.count === 1;
  }

  /**
   * Looks up the acting caseworker’s permissions and municipality.
   * @param employeeNumber - The selected caseworker’s employee number
   * @returns The actor’s permissions and municipality, if found
   */
  async findActor(employeeNumber: string): Promise<{
    isSuperUser: boolean;
    municipalityId: number;
  } | null> {
    return this.prisma.caseWorker.findUnique({
      where: { employeeNumber },
      select: { isSuperUser: true, municipalityId: true },
    });
  }

  /**
   * Lists the municipality’s caseworkers in name and employee-number order.
   * @param municipalityId - The municipality identifier
   * @returns The municipality’s caseworkers
   */
  async findAllByMunicipality(
    municipalityId: number,
  ): Promise<CaseWorkerDetails[]> {
    return this.prisma.caseWorker.findMany({
      where: { municipalityId },
      orderBy: [{ name: 'asc' }, { employeeNumber: 'asc' }],
      select: publicFields,
    });
  }

  /**
   * Finds a caseworker by employee number within the specified municipality.
   * @param municipalityId - The municipality identifier
   * @param employeeNumber - The selected caseworker’s employee number
   * @returns The caseworker in the municipality, if found
   */
  async findByMunicipality(
    municipalityId: number,
    employeeNumber: string,
  ): Promise<CaseWorkerDetails | null> {
    return this.prisma.caseWorker.findUnique({
      where: { municipalityId, employeeNumber },
      select: publicFields,
    });
  }

  /**
   * Stores a caseworker or reports which duplicate prevented creation.
   * @param actorEmployeeNumber - The acting superuser, if using the regular caseworker flow
   * @param data - The caseworker record to store
   * @returns The created caseworker or a conflict
   */
  async create(
    actorEmployeeNumber: string | undefined,
    data: Prisma.CaseWorkerUncheckedCreateInput,
  ): Promise<CreateResult> {
    try {
      return await this.prisma.$transaction(
        /**
         * Verifies access and inserts the caseworker in one transaction.
         * @param tx - The active database transaction
         * @returns The created caseworker or a conflict
         */
        async (tx) => {
          const { municipalityId } = data;
          if (actorEmployeeNumber === undefined) {
            const rows = await tx.$queryRaw<
              { id: number }[]
            >`SELECT id FROM "Municipality"
              WHERE id = ${municipalityId} FOR NO KEY UPDATE`;
            if (!rows.length) return { conflict: 'municipalityNotFound' };

            const existing = await tx.caseWorker.findFirst({
              where: { municipalityId, isSuperUser: true },
              select: { employeeNumber: true },
            });
            if (existing) return { conflict: 'superUserExists' };
          } else if (
            (await lockActorMunicipality(tx, actorEmployeeNumber)) !==
            municipalityId
          ) {
            return { conflict: 'forbidden' };
          }

          if (await isEmailInUse(tx, municipalityId, data.email)) {
            return { conflict: 'email' };
          }

          const caseWorker = await tx.caseWorker.create({
            data,
            select: publicFields,
          });
          await tx.auditLog.create({
            data: {
              action: 'caseWorker.created',
              actorEmployeeNumber,
              targetEmployeeNumber: caseWorker.employeeNumber,
              details:
                actorEmployeeNumber === undefined
                  ? { municipalityId, source: 'localDevelopment' }
                  : { municipalityId },
            },
          });
          return { caseWorker };
        },
      );
    } catch (error) {
      // The primary key enforces employee-number uniqueness across municipalities.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        return { conflict: 'employeeNumber' };
      }
      throw error;
    }
  }

  /**
   * Checks municipality access and saves the update and notification atomically.
   * @param actorEmployeeNumber - The acting superuser’s employee number
   * @param employeeNumber - The selected caseworker’s employee number
   * @param data - The submitted caseworker details
   * @returns The updated caseworker or a conflict
   */
  async update(
    actorEmployeeNumber: string,
    employeeNumber: string,
    data: UpdateCaseWorkerDto,
  ): Promise<UpdateResult> {
    return this.prisma.$transaction(
      /**
       * Serializes municipality role changes and rechecks the actor after locking.
       * @param tx - The active database transaction
       * @returns The updated caseworker or a conflict
       */
      async (tx) => {
        const municipalityId = await lockActorMunicipality(
          tx,
          actorEmployeeNumber,
        );
        if (municipalityId === null) {
          return { conflict: 'forbidden' };
        }

        const current = await tx.caseWorker.findFirst({
          where: { employeeNumber, municipalityId: municipalityId },
          select: publicFields,
        });
        if (!current) {
          return { conflict: 'notFound' };
        }
        if (current.isSuperUser && !data.isSuperUser) {
          const superUsers = await tx.caseWorker.count({
            where: { municipalityId: municipalityId, isSuperUser: true },
          });
          if (superUsers <= 1) {
            return { conflict: 'lastSuperUser' };
          }
        }

        if (
          current.email.toLowerCase() !== data.email &&
          (await isEmailInUse(tx, municipalityId, data.email, employeeNumber))
        ) {
          return { conflict: 'email' };
        }

        if (
          current.name === data.name &&
          current.email === data.email &&
          current.phoneNumber === data.phoneNumber &&
          current.isSuperUser === data.isSuperUser
        ) {
          return { caseWorker: current, changed: false };
        }

        const caseWorker = await tx.caseWorker.update({
          where: { employeeNumber },
          data: {
            ...data,
            notifications: {
              create: {
                message: 'Dine sagsbehandleroplysninger er blevet opdateret.',
              },
            },
          },
          select: publicFields,
        });
        await tx.auditLog.create({
          data: {
            action: 'caseWorker.updated',
            actorEmployeeNumber,
            targetEmployeeNumber: employeeNumber,
            details: {
              name: data.name,
              email: data.email,
              phoneNumber: data.phoneNumber,
              isSuperUser: data.isSuperUser,
            },
          },
        });
        return { caseWorker, changed: true };
      },
    );
  }

  /**
   * Releases the worker’s cases and deletes the worker in one transaction.
   * @param actorEmployeeNumber - The acting superuser’s employee number
   * @param employeeNumber - The selected caseworker’s employee number
   * @returns The number of released cases or a conflict
   */
  async delete(
    actorEmployeeNumber: string,
    employeeNumber: string,
  ): Promise<DeleteResult> {
    return this.prisma.$transaction(
      /**
       * Checks municipal staffing and preserves cases before deleting the worker.
       * @param tx - The active database transaction
       * @returns The number of released cases or a conflict
       */
      async (tx) => {
        const municipalityId = await lockActorMunicipality(
          tx,
          actorEmployeeNumber,
        );
        if (municipalityId === null || actorEmployeeNumber === employeeNumber) {
          return { conflict: 'forbidden' };
        }

        const target = await tx.caseWorker.findFirst({
          where: { employeeNumber, municipalityId },
          select: { isSuperUser: true },
        });
        if (!target) {
          return { conflict: 'notFound' };
        }

        const workers = await tx.caseWorker.count({
          where: { municipalityId },
        });
        if (workers <= 1) {
          return { conflict: 'lastCaseWorker' };
        }
        if (target.isSuperUser) {
          const superUsers = await tx.caseWorker.count({
            where: { municipalityId, isSuperUser: true },
          });
          if (superUsers <= 1) {
            return { conflict: 'lastSuperUser' };
          }
        }

        // Block new case assignments while existing assignments are released.
        await tx.$executeRaw`SELECT "employeeNumber" FROM "CaseWorker"
          WHERE "employeeNumber" = ${employeeNumber} FOR UPDATE`;
        const { count } = await tx.application.updateMany({
          where: { caseWorkerId: employeeNumber },
          data: { caseWorkerId: null, municipalityId },
        });
        await tx.caseWorker.delete({ where: { employeeNumber } });
        await tx.auditLog.create({
          data: {
            action: 'caseWorker.deleted',
            actorEmployeeNumber,
            targetEmployeeNumber: employeeNumber,
            details: { releasedCases: count, municipalityId },
          },
        });
        return { releasedCases: count };
      },
    );
  }
}
