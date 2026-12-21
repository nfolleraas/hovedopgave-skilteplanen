import {
  BadRequestException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ApplicationType } from '../../generated/prisma/enums.js';
import { ActorsService } from '../actors/actors.service.js';
import { AreasService } from '../areas/areas.service.js';
import { DocumentsService } from '../documents/documents.service.js';
import { MunicipalitiesService } from '../municipalities/municipalities.service.js';
import { mapCreateRoadPermit } from './mappers/road-permit.mapper.js';
import { RoadPermitRepository } from './road-permit.repository.js';
import {
  parseRoadPermitDraft,
  parseRoadPermitSubmission,
} from './road-permit.validation.js';
import { usagesForPermit, usageTypes } from './road-permit-options.js';

@Injectable()
export class RoadPermitService {
  /**
   * Initializes the module dependencies.
   * @param roadPermitRepository - Persistence for drafts and submissions
   * @param municipalities - The lookup service for supported municipalities
   * @param areas - The area lifecycle service
   * @param actors - The service that persists actors on submission
   * @param documents - The document lifecycle service
   * @returns The initialized class instance
   */
  constructor(
    private readonly roadPermitRepository: RoadPermitRepository,
    private readonly municipalities: MunicipalitiesService,
    private readonly actors: ActorsService,
    private readonly areas: AreasService,
    private readonly documents: DocumentsService,
  ) {}

  /**
   * Starts a blank road-permit application.
   * @returns The assigned case number and Draft status
   */
  create() {
    return this.roadPermitRepository.create();
  }

  /**
   * Checks the required submission fields and sends the existing draft for processing.
   * @param id - The draft application's case number
   * @param input - The unvalidated permit form payload
   * @returns The submitted case number and InProgress status
   */
  async submit(id: string, input: unknown) {
    const dto = parseRoadPermitSubmission(input);
    const draftType = await this.roadPermitRepository.getSubmissionType(id);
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
    const data = mapCreateRoadPermit(dto, draftType);
    if (!(await this.municipalities.exists(dto.municipalityName))) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        error: 'Bad Request',
        message: 'municipalityName must be a supported municipality.',
        code: 'MUNICIPALITY_UNAVAILABLE',
      });
    }
    if (
      dto.applicantId !== undefined &&
      !(await this.roadPermitRepository.applicantExists(dto.applicantId))
    ) {
      throw new NotFoundException('Applicant not found.');
    }
    if (
      dto.caseWorkerId !== undefined &&
      !(await this.roadPermitRepository.caseWorkerExists(dto.caseWorkerId))
    ) {
      throw new NotFoundException('Caseworker not found.');
    }
    const areaData = this.areas.prepareSubmission(
      id,
      data.type as ApplicationType,
      dto.areas ?? [],
    );
    return this.roadPermitRepository.submit(
      id,
      data,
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
   * Returns the summaries of applications in Draft status.
   * @returns Draft case numbers and titles, with a flag indicating which drafts can be resumed
   */
  findAll() {
    return this.roadPermitRepository.findAll();
  }

  /**
   * Loads the saved form values for the given draft case number.
   * @param id - The draft application's case number
   * @returns The draft metadata and structurally validated form snapshot
   */
  async findOne(id: string) {
    const draft = await this.roadPermitRepository.findOne(id);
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
   * Returns the removal placeholder without deleting a permit.
   * @param id - The numeric permit ID included in the message
   * @returns A placeholder message; no record is deleted
   */
  remove(id: number) {
    return this.roadPermitRepository.remove(id);
  }
}
