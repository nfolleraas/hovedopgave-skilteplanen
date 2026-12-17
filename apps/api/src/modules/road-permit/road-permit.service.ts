import {
  BadRequestException,
  HttpStatus,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ActorsService } from '../actors/actors.service.js';
import { DocumentsService } from '../documents/documents.service.js';
import { MunicipalitiesService } from '../municipalities/municipalities.service.js';
import { developmentApplicantId } from './development-applicant.js';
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
   * @param roadPermitRepository - road permit repository
   * @param municipalities - municipalities
   * @param actors - actors
   * @param documents - The document lifecycle service
   * @returns The initialized class instance
   */
  /**
   * Connects road-permit persistence and municipality lookup.
   * @param roadPermitRepository - The road-permit data repository
   * @param municipalities - The municipality lookup service
   * @returns Nothing
   */
  constructor(
    private readonly roadPermitRepository: RoadPermitRepository,
    private readonly municipalities: MunicipalitiesService,
    private readonly actors: ActorsService,
    private readonly documents: DocumentsService,
  ) {}

  /**
   * Starts a blank road-permit application.
   * @returns The operation result
   */
  create() {
    return this.roadPermitRepository.create();
  }

  /**
   * Checks the required submission fields and sends the existing draft for processing.
   * @param id - id
   * @param input - input
   * @returns The operation result
   */
  async submit(id: string, input: unknown) {
    const dto = parseRoadPermitSubmission(input);
    const data = mapCreateRoadPermit(dto);
    if (!(await this.municipalities.exists(dto.municipalityName))) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        error: 'Bad Request',
        message: 'municipalityName must be a supported municipality.',
        code: 'MUNICIPALITY_UNAVAILABLE',
      });
    }
    // Use the signed-in applicant here once login is available.
    if (process.env.NODE_ENV === 'development') {
      const uuid =
        process.env.DEV_PROFILE_APPLICANT_ID?.trim() || developmentApplicantId;
      data.applicant = { connect: { uuid, isActive: true } };
    }
    return this.roadPermitRepository.submit(id, data, async (transaction) => {
      await this.documents.attach(transaction, id, dto.documents ?? []);
      await this.actors.createForSubmission(transaction, id, dto.actors ?? []);
    });
  }

  /**
   * Returns the summaries of applications in Draft status.
   * @returns The operation result
   */
  findAll() {
    return this.roadPermitRepository.findAll();
  }

  /**
   * Loads the saved form values for the given draft case number.
   * @param id - id
   * @returns The operation result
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
   * @param id - id
   * @param input - input
   * @returns The operation result
   */
  update(id: string, input: unknown) {
    const dto = parseRoadPermitDraft(input);
    return this.roadPermitRepository.update(id, dto, async (transaction) => {
      dto.documents = await this.documents.saveDraft(
        transaction,
        id,
        dto.documents ?? [],
      );
    });
  }

  /**
   * Passes the numeric permit ID to the repository for removal.
   * @param id - id
   * @returns The operation result
   */
  remove(id: number) {
    return this.roadPermitRepository.remove(id);
  }
}
