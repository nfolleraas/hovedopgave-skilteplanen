import {
  BadRequestException,
  ConflictException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { ApplicationType, Status } from '../../generated/prisma/enums.js';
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

@Injectable()
export class RoadPermitRepository {
  /**
   * Receives the Prisma client that runs road-permit transactions.
   * @param prisma - The shared database client.
   * @returns The road-permit repository.
   */
  constructor(private readonly prisma: PrismaService) {}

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
   * @returns The submitted application identifier and status.
   */
  async submit(
    id: string,
    data: CreateRoadPermitData,
    scope: Prisma.ApplicationWhereInput,
  ) {
    return this.prisma.$transaction(async (prisma) => {
      const draft = await prisma.application.updateMany({
        where: {
          AND: [
            scope,
            editableDraft,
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
      // The areas are saved on the draft before submission (UC-034).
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

      const { roadUsePermit, ...applicationData } = data;
      // The scoped update above locked this row and moved it out of Draft.
      const application = await prisma.application.update({
        where: { caseNumber: id, status: Status.InProgress },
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

      return { caseNumber: application.caseNumber, status: application.status };
    });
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
   * Stores unfinished form values only for an owned editable draft.
   * @param id - The draft case number.
   * @param dto - The validated unfinished form values.
   * @param scope - The caller's application access filter.
   * @returns The saved draft identifier and status.
   */
  async update(
    id: string,
    dto: UpdateRoadPermitDto,
    scope: Prisma.ApplicationWhereInput,
  ) {
    const {
      title,
      municipalityName,
      materials,
      materialDraft,
      usageDetails,
      roadMarking,
    } = dto;
    const draft = await this.prisma.application.updateMany({
      where: { AND: [scope, editableDraft, { caseNumber: id }] },
      data: {
        title: title?.trim(),
        roadPermitDraft: {
          title,
          municipalityName,
          materials,
          materialDraft,
          usageDetails,
          roadMarking,
        },
      },
    });
    if (!draft.count) {
      throw new ConflictException(
        'The application is no longer an editable draft.',
      );
    }
    return { caseNumber: id, status: Status.Draft };
  }

  /**
   * Returns placeholder text for removal by permit ID.
   * @param id - The permit identifier.
   * @returns The placeholder removal message.
   */
  remove(id: number) {
    return `This action removes a #${id} roadPermit`;
  }
}
