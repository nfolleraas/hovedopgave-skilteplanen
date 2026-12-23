import {
  BadRequestException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ApplicationType } from '../../generated/prisma/enums.js';
import { ActorsService } from '../actors/actors.service.js';
import type { ApplicationIdentity } from '../applications/applications.service.js';
import { AreasService } from '../areas/areas.service.js';
import { DocumentsService } from '../documents/documents.service.js';
import { AuthorizationService } from '../security/authorization/authorization.service.js';
import { mapCreateRoadPermit } from './mappers/road-permit.mapper.js';
import { RoadPermitRepository } from './road-permit.repository.js';
import type { ApplicantChoice } from './road-permit.types.js';
import {
  parseRoadPermitDraft,
  parseRoadPermitSubmission,
} from './road-permit.validation.js';
import { usagesForPermit, usageTypes } from './road-permit-options.js';

@Injectable()
export class RoadPermitService {
  /**
   * Creates the service for authorized draft operations.
   * @param roadPermitRepository - The repository for scoped application writes.
   * @param authorization - The current request's ownership and municipality checks.
   * @param actors - Persists submitted actors and contacts.
   * @param areas - Validates and persists submitted areas.
   * @param documents - Saves and attaches upload references.
   * @returns The road-permit service.
   */
  constructor(
    private readonly roadPermitRepository: RoadPermitRepository,
    private readonly authorization: AuthorizationService,
    private readonly actors: ActorsService,
    private readonly areas: AreasService,
    private readonly documents: DocumentsService,
  ) {}

  /**
   * Lists active applicants for the administrator's draft dialog.
   * @returns The available applicant choices.
   */
  listApplicants(): Promise<ApplicantChoice[]> {
    return this.roadPermitRepository.listApplicants();
  }

  /**
   * Starts a draft for the signed-in applicant or an administrator's selection.
   * @param applicantId - The applicant selected by an administrator.
   * @returns The created draft identifier and status.
   */
  create(applicantId?: unknown) {
    if (this.authorization.principal().actor === 'ADMINISTRATOR') {
      if (typeof applicantId !== 'string' || !applicantId.trim())
        throw new BadRequestException('Select an applicant.');
      return this.roadPermitRepository.create(applicantId);
    }
    if (applicantId !== undefined)
      throw new BadRequestException(
        'Only administrators can select an applicant.',
      );
    return this.roadPermitRepository.create(this.authorization.applicantId());
  }

  /**
   * Submits an accessible draft linked to the selected supported municipality.
   * @param id - The draft case number.
   * @param input - The untrusted submitted form values.
   * @param revisionOwnerId - The authenticated owner when resubmitting corrections.
   * @returns The submitted application identifier and status.
   */
  async submit(
    id: string,
    input: unknown,
    revisionOwnerId?: string,
  ): Promise<ApplicationIdentity> {
    const dto = parseRoadPermitSubmission(input);
    const scope = revisionOwnerId
      ? { applicantId: revisionOwnerId }
      : this.authorization.applicationScope();
    const draftType = await this.roadPermitRepository.getSubmissionType(
      id,
      scope,
      Boolean(revisionOwnerId),
    );
    const category =
      draftType === ApplicationType.RoadUsePermitEvent
        ? 'roadPermitEvent'
        : 'roadPermit';
    if (
      !usagesForPermit(category).includes(usageTypes[dto.usageDetails.usage])
    ) {
      throw new BadRequestException(
        'usageDetails.usage is unavailable for this permit type.',
      );
    }
    const municipalityId = await this.authorization.municipalityId(
      dto.municipalityName,
    );
    if (municipalityId === null) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        error: 'Bad Request',
        message: 'municipalityName must be a supported municipality.',
        code: 'MUNICIPALITY_UNAVAILABLE',
      });
    }
    if (
      !revisionOwnerId &&
      dto.applicantId !== undefined &&
      !(await this.roadPermitRepository.applicantExists(dto.applicantId))
    ) {
      throw new NotFoundException('Applicant not found.');
    }
    if (
      !revisionOwnerId &&
      dto.caseWorkerId !== undefined &&
      !(await this.roadPermitRepository.caseWorkerExists(dto.caseWorkerId))
    ) {
      throw new NotFoundException('Caseworker not found.');
    }
    const data = mapCreateRoadPermit(dto, municipalityId, draftType);
    if (revisionOwnerId) {
      delete data.caseWorker;
      return this.roadPermitRepository.submit(
        id,
        data,
        scope,
        /**
         * Leaves existing areas, actors and documents untouched during corrections.
         * @returns A resolved promise
         */
        async () => {},
        true,
      );
    }
    const areaData = this.areas.prepareSubmission(
      id,
      data.type as ApplicationType,
      dto.areas ?? [],
    );
    return this.roadPermitRepository.submit(
      id,
      data,
      scope,
      /**
       * Writes the related records as part of the permit submission.
       * @param transaction - The transaction client for these writes
       * @returns A promise that resolves when all related records are written
       */
      async (transaction) => {
        await this.documents.attach(transaction, id, dto.documents ?? []);
        await this.actors.createForSubmission(
          transaction,
          id,
          dto.actors ?? [],
        );
        await this.areas.createForSubmission(transaction, areaData);
      },
    );
  }

  /**
   * Lists all drafts for administrators and owned drafts for applicants.
   * @returns The accessible draft summaries.
   */
  findAll() {
    return this.roadPermitRepository.findAll(
      this.authorization.applicationScope(),
    );
  }

  /**
   * Loads and validates an accessible draft snapshot.
   * @param id - The draft case number.
   * @returns The accessible draft and its parsed form values.
   */
  async findOne(id: string) {
    const draft = await this.roadPermitRepository.findOne(
      id,
      this.authorization.applicationScope(),
    );
    try {
      return {
        ...draft,
        roadPermitDraft: parseRoadPermitDraft(draft.roadPermitDraft ?? {}),
      };
    } catch (error) {
      if (!(error instanceof BadRequestException)) throw error;
      throw new UnprocessableEntityException(
        `The saved draft is invalid. ${error.message}`,
        { cause: error },
      );
    }
  }

  /**
   * Saves an unfinished form without applying submission validation.
   * @param id - The draft application's case number
   * @param input - The unvalidated permit form payload
   * @returns The saved case number and Draft status
   */
  update(id: string, input: unknown) {
    const dto = parseRoadPermitDraft(input);
    return this.roadPermitRepository.update(
      id,
      dto,
      this.authorization.applicationScope(),
      /**
       * Stores canonical document references before the snapshot is saved.
       * @param transaction - The transaction client for these writes
       * @returns A promise that resolves when the document references are ready
       */
      async (transaction) => {
        dto.documents = await this.documents.saveDraft(
          transaction,
          id,
          dto.documents ?? [],
        );
      },
    );
  }

  /**
   * Saves unfinished corrections while the owner may revise the application.
   * @param id - The application case number
   * @param input - The unfinished form values
   * @param ownerId - The authenticated applicant identity
   * @returns The saved case identity and unchanged revision status
   */
  saveRevision(
    id: string,
    input: unknown,
    ownerId: string,
  ): Promise<ApplicationIdentity> {
    return this.roadPermitRepository.update(
      id,
      parseRoadPermitDraft(input),
      { applicantId: ownerId },
      undefined,
      true,
    );
  }

  /**
   * Passes the numeric permit ID to the repository for removal.
   * @param id - The permit identifier.
   * @returns The repository removal result.
   */
  remove(id: number) {
    return this.roadPermitRepository.remove(id);
  }
}
