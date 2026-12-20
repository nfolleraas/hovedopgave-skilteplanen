import {
  BadRequestException,
  HttpStatus,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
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
   * Connects road-permit persistence and municipality lookup.
   * @param roadPermitRepository - The road-permit data repository
   * @param municipalities - The municipality lookup service
   * @returns Nothing
   */
  constructor(
    private readonly roadPermitRepository: RoadPermitRepository,
    private readonly municipalities: MunicipalitiesService,
  ) {}

  /** Starts a blank road-permit application. */
  create() {
    return this.roadPermitRepository.create();
  }

  /**
   * Validates and submits an existing road permit draft.
   * @param id - Case number of the draft
   * @param input - Submitted road permit form
   * @returns The submitted case number and status
   */
  async submit(id: string, input: unknown) {
    const dto = parseRoadPermitSubmission(input);
    const municipalities = await this.municipalities.findAll();
    const municipality = municipalities.find(
      /**
       * Matches the submitted name to an existing municipality.
       * @param choice - An available municipality
       * @returns Whether the choice has the submitted name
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
    // Use the signed-in applicant here once login is available.
    if (process.env.NODE_ENV === 'development') {
      const uuid =
        process.env.DEV_PROFILE_APPLICANT_ID?.trim() || developmentApplicantId;
      data.applicant = { connect: { uuid, isActive: true } };
    }
    return this.roadPermitRepository.submit(id, data);
  }

  /** Returns the summaries of applications in Draft status. */
  findAll() {
    return this.roadPermitRepository.findAll();
  }

  /** Loads the saved form values for the given draft case number. */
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

  /** Saves an unfinished form without applying submission validation. */
  update(id: string, input: unknown) {
    return this.roadPermitRepository.update(id, parseRoadPermitDraft(input));
  }

  /** Passes the numeric permit ID to the repository for removal. */
  remove(id: number) {
    return this.roadPermitRepository.remove(id);
  }
}
