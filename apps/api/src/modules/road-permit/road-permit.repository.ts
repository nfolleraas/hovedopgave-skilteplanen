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
import type { ApplicationIdentity } from '../applications/applications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { UpdateRoadPermitDto } from './dto/update-road-permit.dto.js';
import type { CreateRoadPermitData } from './mappers/road-permit.mapper.js';
import type { ApplicantChoice } from './road-permit.types.js';

const editableDraft = {
  type: {
    in: [ApplicationType.RoadUsePermit, ApplicationType.RoadUsePermitEvent],
  },
  status: Status.Draft,
  roadUsePermit: null,
} satisfies Prisma.ApplicationWhereInput;

const editableRevision = {
  status: Status.ChangeRequired,
  type: editableDraft.type,
} satisfies Prisma.ApplicationWhereInput;

@Injectable()
export class RoadPermitRepository {
  /**
   * Receives the Prisma client that runs road-permit transactions.
   * @param prisma - The shared database client.
   * @returns The road-permit repository.
   */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Reads the saved permit type for a draft or an owner’s revision.
   * @param id - The draft case number
   * @param scope - The authorized application filter
   * @param revision - Whether the applicant is correcting a submission
   * @returns The type of the editable permit
   */
  async getSubmissionType(
    id: string,
    scope: Prisma.ApplicationWhereInput,
    revision: boolean,
  ): Promise<ApplicationType> {
    const filter = revision ? editableRevision : editableDraft;
    const draft = await this.prisma.application.findFirst({
      where: { AND: [scope, filter, { caseNumber: id }] },
      select: { type: true },
    });
    if (!draft) {
      throw new ConflictException(
        'The application is no longer an editable draft.',
      );
    }
    return draft.type;
  }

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
   * Selects only the fields needed to identify an active applicant.
   * @returns Applicant choices sorted by name and email.
   */
  listApplicants(): Promise<ApplicantChoice[]> {
    return this.prisma.applicant.findMany({
      where: { isActive: true },
      select: { uuid: true, name: true, email: true },
      orderBy: [{ name: 'asc' }, { email: 'asc' }],
    });
  }

  /**
   * Creates a draft for an applicant who is still active at creation time.
   * @param applicantId - The validated session or selected applicant identifier.
   * @returns The created draft identifier and status.
   */
  async create(applicantId: string) {
    try {
      return await this.prisma.application.create({
        data: {
          applicant: { connect: { uuid: applicantId, isActive: true } },
          title: '',
          applicantReference: '',
          type: ApplicationType.RoadUsePermit,
          status: Status.Draft,
          roadPermitDraft: {},
        },
        select: { caseNumber: true, status: true },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      )
        throw new NotFoundException('Applicant unavailable.');
      throw error;
    }
  }

  /**
   * Finalizes an accessible draft and creates its linked records atomically.
   * @param id - The draft case number.
   * @param data - The validated permit and municipality linkage.
   * @param scope - The caller's application access filter.
   * @param writeRelated - Writes linked records in the same transaction.
   * @param revision - Whether this is an owner correction to an existing permit.
   * @returns The submitted application identifier and status.
   */
  async submit(
    id: string,
    data: CreateRoadPermitData,
    scope: Prisma.ApplicationWhereInput,
    writeRelated: (transaction: Prisma.TransactionClient) => Promise<void>,
    revision = false,
  ): Promise<ApplicationIdentity> {
    if (typeof writeRelated !== 'function') {
      throw new Error('Road-permit submission requires related record writes.');
    }
    return this.prisma.$transaction(
      /**
       * Claims and persists the application and its related records atomically.
       * @param prisma - The transaction client
       * @returns The submitted application identity and status
       */
      async (prisma) => {
        const draft = await prisma.application.updateMany({
          where: {
            AND: [
              scope,
              revision ? editableRevision : editableDraft,
              { caseNumber: id, applicant: { isActive: true } },
            ],
          },
          data: { status: Status.InProgress },
        });
        if (!draft.count) {
          throw new ConflictException(
            'The application is no longer an editable draft.',
          );
        }
        await writeRelated(prisma);
        if (!(await prisma.area.count({ where: { applicationId: id } }))) {
          throw new UnprocessableEntityException({
            statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
            error: 'Unprocessable Entity',
            message: 'The application must have at least one area.',
            code: 'AREAS_REQUIRED',
          });
        }
        const contactPersons = await prisma.contactPerson.count({
          where: { applicationId: id },
        });
        // Private actors supply their own details and cannot have a separate contact.
        if (
          !contactPersons &&
          !(await prisma.actor.count({
            where: {
              applications: { some: { caseNumber: id } },
              role: 'Private',
            },
          }))
        ) {
          throw new BadRequestException({
            statusCode: HttpStatus.BAD_REQUEST,
            error: 'Bad Request',
            message: 'The application must have at least one contact person.',
            code: 'CONTACT_PERSON_REQUIRED',
          });
        }

        if (
          revision &&
          !(await prisma.document.count({
            where: { applicationId: id, documentType: DocumentType.SignPlan },
          }))
        ) {
          throw new BadRequestException(
            'At least one completed sign plan is required.',
          );
        }

        const { roadUsePermit, ...applicationData } = data;
        // The scoped update above locked this row and moved it out of Draft.
        const application = await prisma.application.update({
          where: { caseNumber: id, status: Status.InProgress },
          data: {
            ...applicationData,
            ...(revision && {
              trafficCalmingMeasures: {
                deleteMany: {},
                ...applicationData.trafficCalmingMeasures,
              },
            }),
            roadPermitDraft: Prisma.DbNull,
          },
        });
        if (revision) {
          const { materials, ...permitData } = roadUsePermit.create;
          await prisma.roadUsePermit.update({
            where: { caseNumber: application.caseNumber },
            data: {
              ...permitData,
              materials: { deleteMany: {}, create: materials?.create },
            },
          });
        } else {
          await prisma.roadUsePermit.create({
            data: {
              ...roadUsePermit.create,
              applicationId: application.caseNumber,
              application: { connect: { caseNumber: application.caseNumber } },
            },
          });
        }

        return {
          caseNumber: application.caseNumber,
          status: application.status,
        };
      },
    );
  }

  /**
   * Lists only draft summaries within the caller's resource scope.
   * @param scope - The caller's application access filter.
   * @returns The accessible draft summaries.
   */
  async findAll(scope: Prisma.ApplicationWhereInput) {
    const drafts = await this.prisma.application.findMany({
      where: { AND: [scope, { status: Status.Draft }] },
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
   * Loads an editable draft within the caller's scope.
   * @param id - The draft case number.
   * @param scope - The caller's application access filter.
   * @returns The saved draft snapshot.
   */
  async findOne(id: string, scope: Prisma.ApplicationWhereInput) {
    const draft = await this.prisma.application.findFirst({
      where: { AND: [scope, editableDraft, { caseNumber: id }] },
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
   * @param scope - The caller’s application access filter.
   * @param saveUploads - Optional module-owned upload retention work
   * @param revision - Whether the owner is saving corrections
   * @returns The saved case number and unchanged status
   */
  async update(
    id: string,
    dto: UpdateRoadPermitDto,
    scope: Prisma.ApplicationWhereInput,
    saveUploads?: (transaction: Prisma.TransactionClient) => Promise<void>,
    revision = false,
  ): Promise<ApplicationIdentity> {
    const status = revision ? Status.ChangeRequired : Status.Draft;
    /**
     * Persists the snapshot while preventing concurrent submission or cleanup.
     * @param transaction - The draft transaction or direct repository client
     * @returns The saved draft summary
     */
    const save = async (transaction: Prisma.TransactionClient) => {
      const draft = await transaction.application.updateMany({
        where: {
          AND: [
            scope,
            revision ? { status, type: editableDraft.type } : editableDraft,
            { caseNumber: id },
          ],
        },
        data: saveUploads
          ? { status }
          : {
              title: dto.title?.trim(),
              applicantReference: dto.applicantReference,
              roadPermitDraft: JSON.parse(
                JSON.stringify(dto),
              ) as Prisma.InputJsonObject,
            },
      });
      if (!draft.count)
        throw new ConflictException(
          'The application is no longer an editable draft.',
        );
      await saveUploads?.(transaction);
      if (saveUploads)
        await transaction.application.update({
          where: { caseNumber: id },
          data: {
            title: dto.title?.trim(),
            applicantReference: dto.applicantReference,
            roadPermitDraft: JSON.parse(
              JSON.stringify(dto),
            ) as Prisma.InputJsonObject,
          },
        });
      return { caseNumber: id, status };
    };
    return saveUploads ? this.prisma.$transaction(save) : save(this.prisma);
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
