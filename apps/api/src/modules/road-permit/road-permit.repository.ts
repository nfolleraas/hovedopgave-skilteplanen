import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { ApplicationType, Status } from '../../generated/prisma/enums.js';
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

@Injectable()
export class RoadPermitRepository {
  /**
   * Receives the Prisma client that runs road-permit transactions.
   * @param prisma - The application-managed database client
   * @returns The initialized class instance
   */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Reads the saved permit type before validating a submission.
   * @param id - The draft case number
   * @returns The application type of the editable draft
   */
  async getSubmissionType(id: string): Promise<ApplicationType> {
    const draft = await this.prisma.application.findFirst({
      where: { ...editableDraft, caseNumber: id },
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
   * Creates an application before its permit, applicant, or location details exist.
   * @returns The assigned case number and Draft status
   */
  async create() {
    return this.prisma.application.create({
      data: {
        title: '',
        applicantReference: '',
        type: ApplicationType.RoadUsePermit,
        status: Status.Draft,
        roadPermitDraft: {},
      },
      select: { caseNumber: true, status: true },
    });
  }

  /**
   * Finalizes the draft and creates its linked records in one transaction.
   * @param id - The draft application's case number
   * @param data - The validated application and permit fields to persist
   * @param writeRelated - Related module writes using the same transaction
   * @returns The submitted case number and InProgress status
   */
  async submit(
    id: string,
    data: CreateRoadPermitData,
    writeRelated: (transaction: Prisma.TransactionClient) => Promise<void>,
  ) {
    if (typeof writeRelated !== 'function') {
      throw new Error('Road-permit submission requires related record writes.');
    }
    return this.prisma.$transaction(
      /**
       * Claims the draft and persists all submission records atomically.
       * @param prisma - The transaction client for these writes
       * @returns The submitted case number and status
       */
      async (prisma) => {
        const draft = await prisma.application.updateMany({
          where: { ...editableDraft, caseNumber: id },
          data: { status: Status.InProgress },
        });
        if (!draft.count) {
          throw new ConflictException(
            'The application is no longer an editable draft.',
          );
        }
        await writeRelated(prisma);
        const { roadUsePermit, ...applicationData } = data;
        const application = await prisma.application.update({
          where: { caseNumber: id },
          data: {
            ...applicationData,
            roadPermitDraft: Prisma.DbNull,
          },
        });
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
   * @returns Draft case numbers and titles, with a flag indicating which drafts can be resumed
   */
  async findAll() {
    const drafts = await this.prisma.application.findMany({
      where: { status: Status.Draft },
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
   * @returns The case number, type, status, and saved JSON snapshot
   */
  async findOne(id: string) {
    const draft = await this.prisma.application.findFirst({
      where: { ...editableDraft, caseNumber: id },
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
   * @param saveUploads - Optional module-owned upload retention work
   * @returns The saved case number and Draft status
   */
  async update(
    id: string,
    dto: UpdateRoadPermitDto,
    saveUploads?: (transaction: Prisma.TransactionClient) => Promise<void>,
  ) {
    /**
     * Persists the snapshot while preventing concurrent submission or cleanup.
     * @param transaction - The draft transaction or direct repository client
     * @returns The saved draft summary
     */
    const save = async (transaction: Prisma.TransactionClient) => {
      const draft = await transaction.application.updateMany({
        where: { ...editableDraft, caseNumber: id },
        data: saveUploads
          ? { status: Status.Draft }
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
      return { caseNumber: id, status: Status.Draft };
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
