import {
  BadRequestException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { getDevelopmentApplicantId } from '../../common/development-applicant.js';
import type { ApplicationType } from '../../generated/prisma/enums.js';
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
   * Starts a blank application for the supplied applicant or development profile.
   * @param applicantId - The authenticated applicant when called from HTTP
   * @returns The created draft identity and status
   */
  create(applicantId = getDevelopmentApplicantId()) {
    if (applicantId) return this.roadPermitRepository.create(applicantId);
    return this.roadPermitRepository.create();
  }

  /**
   * Validates and submits an existing road permit draft.
   * @param id - Case number of the draft
   * @param input - Submitted road permit form
   * @param owner - The revision owner ID or the authenticated draft owner
   * @returns The submitted case number and status
   */
  async submit(
    id: string,
    input: unknown,
    owner?: string | { draftOwnerId: string },
  ) {
    const dto = parseRoadPermitSubmission(input);
    const municipalities = await this.municipalities.findAll();
    const municipality = municipalities.find(
      /**
       * Matches the selected name to an existing municipality relation.
       * @param choice - An available municipality
       * @returns Whether the choice matches the submitted selection
       */
      (choice) => choice.name === dto.municipalityName,
    );
    if (!municipality) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        error: 'Bad Request',
        message: 'municipalityName must be a supported municipality.',
        code: 'MUNICIPALITY_UNAVAILABLE',
      });
    }
    const data = mapCreateRoadPermit(dto, municipality.id);
    if (typeof owner === 'string') {
      // Corrections do not change ownership or caseworker assignment.
      delete data.applicant;
      delete data.caseWorker;
      return this.roadPermitRepository.submit(id, data, owner);
    }
    const draftOwnerId = owner?.draftOwnerId;
    if (draftOwnerId) delete data.applicant;
    const uuid = draftOwnerId ? undefined : getDevelopmentApplicantId();
    if (dto.applicantId === undefined && uuid) {
      data.applicant = { connect: { uuid, isActive: true } };
    }
    if (
      !draftOwnerId &&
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
      draftOwnerId,
    );
  }

  /**
   * Returns the summaries of applications in Draft status.
   * @param applicantId - The authenticated applicant when called from HTTP
   * @returns Draft case numbers and titles, with a flag indicating which drafts can be resumed
   */
  findAll(applicantId?: string) {
    return this.roadPermitRepository.findAll(applicantId);
  }

  /**
   * Loads the saved form values for the given draft case number.
   * @param id - The draft application's case number
   * @param applicantId - The authenticated applicant when called from HTTP
   * @returns The draft metadata and structurally validated form snapshot
   */
  async findOne(id: string, applicantId?: string) {
    const draft = await this.roadPermitRepository.findOne(id, applicantId);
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
   * @param applicantId - The authenticated applicant when called from HTTP
   * @returns The saved case number and Draft status
   */
  update(id: string, input: unknown, applicantId?: string) {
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
      applicantId,
    );
  }

  /**
   * Saves unfinished corrections while the owner may revise the application.
   * @param id - The application case number
   * @param input - The unfinished form values
   * @param ownerId - The authenticated applicant identity
   * @returns The saved case identity and unchanged revision status
   */
  saveRevision(id: string, input: unknown, ownerId: string) {
    return this.roadPermitRepository.update(
      id,
      parseRoadPermitDraft(input),
      ownerId,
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
