import {
  BadRequestException,
  ConflictException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import {
  ApplicationType,
  DocumentType,
  Status,
} from '../../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { UpdateRoadPermitDto } from './dto/update-road-permit.dto.js';
import type { CreateRoadPermitData } from './mappers/road-permit.mapper.js';

const editableDraft = {
  type: {
    in: [ApplicationType.RoadUsePermit, ApplicationType.RoadUsePermitEvent],
  },
  status: Status.Draft,
  roadUsePermit: null,
} satisfies Prisma.ApplicationWhereInput;

/**
 * Restricts a query to an active applicant when an applicant scope is supplied.
 * @param applicantId - The authenticated applicant, if this is a scoped operation
 * @returns The applicant predicate, or an empty predicate for internal operations
 */
function activeDraftOwner(applicantId?: string): Prisma.ApplicationWhereInput {
  return applicantId === undefined
    ? {}
    : { applicantId, applicant: { isActive: true } };
}

@Injectable()
export class RoadPermitRepository {
  /**
   * Receives the Prisma client that runs road-permit transactions.
   * @param prisma - The application-managed database client
   * @returns The initialized class instance
   */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Checks whether a submitted applicant identifier refers to an existing record.
   * @param uuid - The applicant identifier supplied for submission
   * @returns Whether the applicant exists
   */
  async applicantExists(uuid: string): Promise<boolean> {
    const applicant = await this.prisma.applicant.findUnique({
      where: { uuid },
      select: { uuid: true },
    });
    return applicant !== null;
  }

  /**
   * Checks whether a submitted employee number refers to an existing caseworker.
   * @param employeeNumber - The caseworker identifier supplied for submission
   * @returns Whether the caseworker exists
   */
  async caseWorkerExists(employeeNumber: string): Promise<boolean> {
    const caseWorker = await this.prisma.caseWorker.findUnique({
      where: { employeeNumber },
      select: { employeeNumber: true },
    });
    return caseWorker !== null;
  }

  /**
   * Creates an unfinished application with an owner when one is available.
   * @param applicantId - The development applicant identity, if configured
   * @returns The created draft identity and status
   */
  async create(applicantId?: string) {
    return this.prisma.application.create({
      data: {
        title: '',
        applicantReference: '',
        type: ApplicationType.RoadUsePermit,
        status: Status.Draft,
        roadPermitDraft: {},
        ...(applicantId
          ? { applicant: { connect: { uuid: applicantId, isActive: true } } }
          : {}),
      },
      select: { caseNumber: true, status: true },
    });
  }

  /**
   * Finalizes an editable application and saves its linked permit atomically.
   * @param id - The application case number
   * @param data - Validated application data
   * @param writeRelated - Related draft writes or the authenticated revision owner
   * @param draftOwnerId - Applicant whose draft may be submitted
   * @returns The submitted application identity and status
   */
  async submit(
    id: string,
    data: CreateRoadPermitData,
    writeRelated:
      | string
      | ((transaction: Prisma.TransactionClient) => Promise<void>),
    draftOwnerId?: string,
  ) {
    const ownerId = typeof writeRelated === 'string' ? writeRelated : undefined;
    if (!ownerId && typeof writeRelated !== 'function') {
      throw new Error('Road-permit submission requires related record writes.');
    }
    return this.prisma.$transaction(
      /**
       * Claims and persists the application atomically.
       * @param prisma - The transaction client
       * @returns The submitted application identity and status
       */
      async (prisma) => {
        const draft = await prisma.application.updateMany({
          where: ownerId
            ? {
                caseNumber: id,
                applicantId: ownerId,
                type: editableDraft.type,
                status: Status.ChangeRequired,
              }
            : {
                ...editableDraft,
                caseNumber: id,
                ...activeDraftOwner(draftOwnerId),
              },
          data: { status: Status.InProgress },
        });
        if (!draft.count) {
          throw new ConflictException(
            'The application is no longer an editable draft.',
          );
        }
        if (typeof writeRelated === 'function') {
          await writeRelated(prisma);
        } else {
          if (!(await prisma.area.count({ where: { applicationId: id } }))) {
            throw new UnprocessableEntityException({
              statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
              error: 'Unprocessable Entity',
              message: 'The application must have at least one area.',
              code: 'AREAS_REQUIRED',
            });
          }
          // Contact persons are saved separately, through /api/contact-persons.
          const contactPersons = await prisma.contactPerson.count({
            where: { applicationId: id },
          });
          if (!contactPersons) {
            throw new BadRequestException({
              statusCode: HttpStatus.BAD_REQUEST,
              error: 'Bad Request',
              message: 'The application must have at least one contact person.',
              code: 'CONTACT_PERSON_REQUIRED',
            });
          }
          const signPlans = await prisma.document.count({
            where: { applicationId: id, documentType: DocumentType.SignPlan },
          });
          if (!signPlans) {
            throw new BadRequestException(
              'At least one completed sign plan is required.',
            );
          }
        }
        const { roadUsePermit, ...applicationData } = data;
        const application = await prisma.application.update({
          where: { caseNumber: id },
          data: {
            ...applicationData,
            ...(ownerId
              ? {
                  trafficCalmingMeasures: {
                    deleteMany: {},
                    ...applicationData.trafficCalmingMeasures,
                  },
                }
              : {}),
            roadPermitDraft: Prisma.DbNull,
          },
        });
        if (ownerId) {
          const { materials, ...permitData } = roadUsePermit.create;
          await prisma.roadUsePermit.update({
            where: { caseNumber: application.caseNumber },
            data: {
              ...permitData,
              materials: { deleteMany: {}, create: materials?.create },
            },
          });
        } else
          await prisma.roadUsePermit.create({
            data: {
              ...roadUsePermit.create,
              applicationId: application.caseNumber,
              application: { connect: { caseNumber: application.caseNumber } },
            },
          });

        return {
          caseNumber: application.caseNumber,
          status: application.status,
        };
      },
    );
  }

  /**
   * Lists draft summaries and identifies drafts that the road-permit form can open.
   * @param applicantId - Applicant whose drafts may be listed
   * @returns Draft case numbers and titles, with a flag indicating which drafts can be resumed
   */
  async findAll(applicantId?: string) {
    const drafts = await this.prisma.application.findMany({
      where: { status: Status.Draft, ...activeDraftOwner(applicantId) },
      select: {
        caseNumber: true,
        title: true,
        type: true,
        roadUsePermit: { select: { applicationId: true } },
      },
      orderBy: [{ title: 'asc' }, { caseNumber: 'asc' }],
    });

    return drafts.map(({ caseNumber, title, type, roadUsePermit }) => ({
      caseNumber,
      title,
      canResume:
        editableDraft.type.in.some((allowedType) => allowedType === type) &&
        roadUsePermit === null,
    }));
  }

  /**
   * Returns the saved form snapshot for an editable draft.
   * @param id - The draft application's case number
   * @param draftOwnerId - Applicant whose draft may be loaded
   * @returns The case number, type, status, and saved JSON snapshot
   */
  async findOne(id: string, draftOwnerId?: string) {
    const draft = await this.prisma.application.findFirst({
      where: {
        ...editableDraft,
        caseNumber: id,
        ...activeDraftOwner(draftOwnerId),
      },
      select: {
        caseNumber: true,
        type: true,
        status: true,
        roadPermitDraft: true,
      },
    });
    if (!draft) throw new NotFoundException('Road-permit draft not found.');
    return draft;
  }

  /**
   * Saves the complete draft and its upload references under one application lock.
   * @param id - The application's case number
   * @param dto - The structurally validated draft snapshot
   * @param saveUploads - Upload retention work or the authenticated revision owner
   * @param draftOwnerId - Applicant whose draft may be saved
   * @returns The saved case number and unchanged editable status
   */
  async update(
    id: string,
    dto: UpdateRoadPermitDto,
    saveUploads?:
      | string
      | ((transaction: Prisma.TransactionClient) => Promise<void>),
    draftOwnerId?: string,
  ) {
    const ownerId = typeof saveUploads === 'string' ? saveUploads : undefined;
    const retainUploads =
      typeof saveUploads === 'function' ? saveUploads : undefined;
    const status = ownerId ? Status.ChangeRequired : Status.Draft;
    /**
     * Persists the snapshot while preventing concurrent submission or cleanup.
     * @param transaction - The draft transaction or direct repository client
     * @returns The saved draft summary
     */
    const save = async (transaction: Prisma.TransactionClient) => {
      const draft = await transaction.application.updateMany({
        where: ownerId
          ? {
              caseNumber: id,
              applicantId: ownerId,
              type: editableDraft.type,
              status,
            }
          : {
              ...editableDraft,
              caseNumber: id,
              ...activeDraftOwner(draftOwnerId),
            },
        data: retainUploads
          ? { status }
          : {
              title: dto.title?.trim(),
              roadPermitDraft: JSON.parse(
                JSON.stringify(dto),
              ) as Prisma.InputJsonObject,
            },
      });
      if (!draft.count)
        throw new ConflictException(
          'The application is no longer an editable draft.',
        );
      await retainUploads?.(transaction);
      if (retainUploads)
        await transaction.application.update({
          where: { caseNumber: id },
          data: {
            title: dto.title?.trim(),
            roadPermitDraft: JSON.parse(
              JSON.stringify(dto),
            ) as Prisma.InputJsonObject,
          },
        });
      return { caseNumber: id, status };
    };
    return retainUploads ? this.prisma.$transaction(save) : save(this.prisma);
  }

  /**
   * Returns placeholder text for removal by permit ID.
   * @param id - The numeric permit ID included in the message
   * @returns A placeholder message; no record is deleted
   */
  remove(id: number) {
    return `This action removes a #${id} roadPermit`;
  }
}
