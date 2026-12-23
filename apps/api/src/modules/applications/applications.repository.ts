import { Injectable } from '@nestjs/common';
import type { Application, Prisma } from '../../generated/prisma/client.js';
import type { Status } from '../../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ApplicationDecision } from './rules/application-decision-rules.js';

const addressFields = {
  street: true,
  houseNumber: true,
  postalCode: true,
  city: true,
} satisfies Prisma.AddressSelect;

const summaryFields = {
  caseNumber: true,
  title: true,
  type: true,
  status: true,
  roadUsePermit: { select: { startDate: true } },
} satisfies Prisma.ApplicationSelect;

/**
 * Builds the fields a caseworker reviews. Contact persons are filtered to the
 * application, because an actor can be on several applications.
 * @param caseNumber - The reviewed application's case number
 * @returns The Prisma select for the review
 */
function detailFields(caseNumber: string) {
  return {
    caseNumber: true,
    title: true,
    type: true,
    status: true,
    trafficChanges: true,
    accessWays: true,
    municipality: { select: { name: true } },
    roadUsePermit: {
      select: {
        startDate: true,
        endDate: true,
        usage: true,
        usageDescription: true,
        materials: {
          select: { uuid: true, type: true, amount: true, description: true },
          orderBy: { uuid: 'asc' },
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
      },
      orderBy: { uuid: 'asc' },
    },
    trafficCalmingMeasures: {
      select: {
        id: true,
        type: true,
        protectionLevel: true,
        scope: true,
        description: true,
      },
      orderBy: { type: 'asc' },
    },
    actors: {
      select: {
        uuid: true,
        name: true,
        role: true,
        phoneNumber: true,
        email: true,
        cvrNumber: true,
        department: true,
        address: { select: addressFields },
        contactPersons: {
          where: { applicationId: caseNumber },
          select: {
            uuid: true,
            name: true,
            availability: true,
            phoneNumber: true,
            email: true,
          },
          orderBy: { uuid: 'asc' },
        },
      },
      orderBy: { name: 'asc' },
    },
    documents: {
      select: {
        uuid: true,
        name: true,
        documentType: true,
        url: true,
        date: true,
      },
      orderBy: { date: 'asc' },
    },
    applicant: {
      select: {
        name: true,
        type: true,
        phoneNumber: true,
        email: true,
        cvrNumber: true,
        address: { select: addressFields },
      },
    },
  } satisfies Prisma.ApplicationSelect;
}

export type ApplicationSummaryRecord = Prisma.ApplicationGetPayload<{
  select: typeof summaryFields;
}>;

export type ApplicationDetailsRecord = Prisma.ApplicationGetPayload<{
  select: ReturnType<typeof detailFields>;
}>;

/** What the service needs to know before registering a decision. */
export type DecisionTarget = Pick<
  Application,
  'caseNumber' | 'type' | 'status' | 'applicantId'
>;

/** The decision and its audit entry, written in one transaction. */
export interface DecisionWrite {
  caseNumber: string;
  fromStatus: Status;
  decision: ApplicationDecision;
  auditLog: Prisma.AuditLogCreateInput;
}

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
  applicantReference: true,
  roadPermitDraft: true,
  trafficChanges: true,
  accessWays: true,
  municipality: { select: { name: true } },
  roadUsePermit: {
    select: {
      usageDescription: true,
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
  /**
   * Injects the shared Prisma client for application queries.
   * @param prisma - The shared database client
   * @returns Nothing
   */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Creates an application.
   * @param data - The application to create
   * @returns The saved application
   */
  create(data: Prisma.ApplicationCreateInput): Promise<Application> {
    return this.prisma.application.create({ data });
  }

  /**
   * Updates an application by its case number.
   * @param caseNumber - The application's case number
   * @param data - The changes to save
   * @returns The updated application
   */
  update(
    caseNumber: string,
    data: Prisma.ApplicationUpdateInput,
  ): Promise<Application> {
    return this.prisma.application.update({ where: { caseNumber }, data });
  }

  /**
   * Deletes an application by its case number.
   * @param caseNumber - The application's case number
   * @returns The deleted application
   */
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

  /**
   * Finds an application by its case number.
   * @param caseNumber - The application's case number
   * @returns The application, or null when it does not exist
   */
  get(caseNumber: string): Promise<Application | null> {
    return this.prisma.application.findUnique({ where: { caseNumber } });
  }

  /**
   * Lists every application.
   * @returns All applications
   */
  getAll(): Promise<Application[]> {
    return this.prisma.application.findMany();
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
   * Lists applications with any of the statuses, earliest permit start date
   * first.
   * @param statuses - The statuses to list
   * @param scope - The caller's application access filter
   * @returns The application summaries
   */
  findAllByStatuses(
    statuses: readonly Status[],
    scope: Prisma.ApplicationWhereInput,
  ): Promise<ApplicationSummaryRecord[]> {
    return this.prisma.application.findMany({
      where: { AND: [scope, { status: { in: [...statuses] } }] },
      select: summaryFields,
      orderBy: [{ roadUsePermit: { startDate: 'asc' } }, { caseNumber: 'asc' }],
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

  /**
   * Loads everything a caseworker reviews on one application.
   * @param caseNumber - The application's case number
   * @param scope - The caller's application access filter
   * @returns The application details, or null when it does not exist or is
   * outside the scope
   */
  findDetails(
    caseNumber: string,
    scope: Prisma.ApplicationWhereInput,
  ): Promise<ApplicationDetailsRecord | null> {
    return this.prisma.application.findFirst({
      where: { AND: [scope, { caseNumber }] },
      select: detailFields(caseNumber),
    });
  }

  /**
   * Finds the fields needed to check and log a decision.
   * @param caseNumber - The application's case number
   * @param scope - The caller's application access filter
   * @returns The decision target, or null when it does not exist or is
   * outside the scope
   */
  findDecisionTarget(
    caseNumber: string,
    scope: Prisma.ApplicationWhereInput,
  ): Promise<DecisionTarget | null> {
    return this.prisma.application.findFirst({
      where: { AND: [scope, { caseNumber }] },
      select: { caseNumber: true, type: true, status: true, applicantId: true },
    });
  }

  /**
   * Registers the decision and its audit entry atomically. The status is
   * only changed while it still has the expected value, so two caseworkers
   * cannot both decide the same application.
   * @param write - The decision, the expected status and the audit entry
   * @returns Whether the decision was registered
   */
  decide(write: DecisionWrite): Promise<boolean> {
    return this.prisma.$transaction(
      /**
       * Changes the status and writes the audit entry in one transaction.
       * @param tx - The active database transaction
       * @returns Whether the decision was registered
       */
      async (tx) => {
        const { count } = await tx.application.updateMany({
          where: { caseNumber: write.caseNumber, status: write.fromStatus },
          data: { status: write.decision },
        });
        if (count === 0) {
          return false;
        }

        await tx.auditLog.create({ data: write.auditLog });
        return true;
      },
    );
  }
}
