import {
  BadRequestException,
  HttpStatus,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import { MunicipalitiesService } from '../municipalities/municipalities.service.js';
import { AuthorizationService } from '../security/authorization/authorization.service.js';
import { mapCreateRoadPermit } from './mappers/road-permit.mapper.js';
import { RoadPermitRepository } from './road-permit.repository.js';
import {
  parseRoadPermitDraft,
  parseRoadPermitSubmission,
} from './road-permit.validation.js';

@Injectable()
export class RoadPermitService {
  /**
   * Creates the service for authenticated applicant draft operations.
   * @param roadPermitRepository - The repository for scoped application writes.
   * @param municipalities - The service validating supported municipality choices.
   * @param authorization - The current request's ownership and municipality checks.
   * @returns The road-permit service.
   */
  constructor(
    private readonly roadPermitRepository: RoadPermitRepository,
    private readonly municipalities: MunicipalitiesService,
    private readonly authorization: AuthorizationService,
  ) {}

  /**
   * Starts a draft owned by the authenticated applicant.
   * @returns The created draft identifier and status.
   */
  create() {
    return this.roadPermitRepository.create(this.authorization.applicantId());
  }

  /**
   * Submits an owned draft linked to the selected supported municipality.
   * @param id - The draft case number.
   * @param input - The untrusted submitted form values.
   * @returns The submitted application identifier and status.
   */
  async submit(id: string, input: unknown) {
    const dto = parseRoadPermitSubmission(input);
    const applicantId = this.authorization.applicantId();
    const municipalityId = await this.authorization.municipalityId(
      dto.municipalityName,
    );
    if (
      municipalityId === null ||
      !(await this.municipalities.exists(dto.municipalityName))
    ) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        error: 'Bad Request',
        message: 'municipalityName must be a supported municipality.',
        code: 'MUNICIPALITY_UNAVAILABLE',
      });
    }
    const data = mapCreateRoadPermit(dto, applicantId, municipalityId);
    return this.roadPermitRepository.submit(
      id,
      data,
      this.authorization.applicationScope(),
    );
  }

  /**
   * Lists draft summaries belonging to the current applicant.
   * @returns The accessible draft summaries.
   */
  findAll() {
    return this.roadPermitRepository.findAll(
      this.authorization.applicationScope(),
    );
  }

  /**
   * Loads and validates an owned draft snapshot.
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
   * Saves unfinished values within the authenticated applicant's draft scope.
   * @param id - The draft case number.
   * @param input - The untrusted unfinished form values.
   * @returns The saved draft identifier and status.
   */
  update(id: string, input: unknown) {
    return this.roadPermitRepository.update(
      id,
      parseRoadPermitDraft(input),
      this.authorization.applicationScope(),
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
