import {
  BadRequestException,
  HttpStatus,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import { getDevelopmentApplicantId } from '../../common/development-applicant.js';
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
   * Connects road-permit persistence and municipality lookup.
   * @param roadPermitRepository - The road-permit data repository
   * @param municipalities - The municipality lookup service
   * @returns Nothing
   */
  constructor(
    private readonly roadPermitRepository: RoadPermitRepository,
    private readonly municipalities: MunicipalitiesService,
  ) {}

  /**
   * Starts a blank application owned by the active development applicant.
   * @returns The created draft identity and status
   */
  create() {
    const applicantId = getDevelopmentApplicantId();
    if (applicantId) return this.roadPermitRepository.create(applicantId);
    return this.roadPermitRepository.create();
  }

  /**
   * Validates and submits an existing road permit draft.
   * @param id - Case number of the draft
   * @param input - Submitted road permit form
   * @param ownerId - Authenticated revision owner, when resubmitting
   * @returns The submitted case number and status
   */
  async submit(id: string, input: unknown, ownerId?: string) {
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
    // Use the signed-in applicant here once login is available.
    const uuid = getDevelopmentApplicantId();
    if (!ownerId && uuid) {
      data.applicant = { connect: { uuid, isActive: true } };
    }
    if (ownerId) return this.roadPermitRepository.submit(id, data, ownerId);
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

  /** Passes the numeric permit ID to the repository for removal. */
  remove(id: number) {
    return this.roadPermitRepository.remove(id);
  }
}
