import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { MunicipalityManager } from '../security/authorization/authorization.types.js';
import { CreateMunicipalityDto } from './dto/create-municipality.dto.js';
import { UpdateMunicipalityDto } from './dto/update-municipality.dto.js';
import {
  MunicipalitiesRepository,
  type MunicipalityChoice,
  type MunicipalityWithAddress,
} from './municipalities.repository.js';
import {
  validateCreateMunicipality,
  validateUpdateMunicipality,
} from './municipalities.validator.js';

@Injectable()
export class MunicipalitiesService {
  private readonly logger = new Logger(MunicipalitiesService.name);

  /**
   * Receives the repository that performs database operations for
   * municipalities.
   * @param municipalitiesRepository - The municipality data repository
   * @returns Nothing
   */
  constructor(
    private readonly municipalitiesRepository: MunicipalitiesRepository,
  ) {}

  /**
   * Lists municipality choices in Danish alphabetical order.
   * @returns The identifiers and names of the configured municipalities
   */
  async findAll(): Promise<MunicipalityChoice[]> {
    const municipalities = await this.municipalitiesRepository.findAll();
    return municipalities.sort(
      /**
       * Compares two municipality names using Danish collation.
       * @param first - The first municipality choice
       * @param second - The second municipality choice
       * @returns The sort order of the two names
       */
      (first, second) => first.name.localeCompare(second.name, 'da'),
    );
  }

  /**
   * Checks whether the name is available for application submissions.
   * @param name - The municipality name
   * @returns Whether a municipality has the supplied name
   */
  exists(name: string): Promise<boolean> {
    return this.municipalitiesRepository.exists(name);
  }

  /**
   * Looks up the municipality and includes its address.
   * @param id - The municipality identifier
   * @returns The municipality with its address
   * @throws NotFoundException if the ID does not match a municipality.
   */
  async findById(id: number): Promise<MunicipalityWithAddress> {
    const municipality = await this.municipalitiesRepository.findById(id);

    if (!municipality) {
      throw new NotFoundException('Kommunen blev ikke fundet');
    }

    return municipality;
  }

  /**
   * Validates the creation request and saves the municipality with its
   * address.
   * @param data - The new municipality fields.
   * @returns The municipality saved by the database.
   */
  async create(data: CreateMunicipalityDto): Promise<MunicipalityWithAddress> {
    validateCreateMunicipality(data);

    const municipality = await this.municipalitiesRepository.create(data);

    this.logger.log({
      municipalityName: municipality.name,
      timestamp: new Date().toISOString(),
      type: 'municipality',
      change: 'created',
      municipalityId: municipality.id,
    });

    return municipality;
  }

  /**
   * Validates the contact details and address and checks that the municipality
   * exists before updating it. Returns the saved record.
   * @param id - The municipality identifier
   * @param data - The submitted contact details and address
   * @param manager - The account authorized for this update.
   * @returns The saved municipality with its address
   */
  async update(
    id: number,
    data: UpdateMunicipalityDto,
    manager: MunicipalityManager,
  ): Promise<MunicipalityWithAddress> {
    validateUpdateMunicipality(data);

    const { municipality, changedFields } =
      await this.municipalitiesRepository.update(id, data, manager);

    if (changedFields.length > 0) {
      this.logger.log({
        municipalityId: municipality.id,
        ...(typeof manager === 'string'
          ? { employeeNumber: manager, employeeNumberSource: 'authenticated' }
          : { administratorId: manager.administratorId }),
        timestamp: new Date().toISOString(),
        type: 'municipality',
        change: 'updated',
        changedFields,
      });
    }

    return municipality;
  }
}
