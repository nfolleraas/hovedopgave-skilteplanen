import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { UpdateMunicipalityDto } from './dto/update-municipality.dto.js';
import {
  MunicipalitiesRepository,
  type MunicipalityWithAddress,
} from './municipalities.repository.js';
import { validateUpdateMunicipality } from './municipalities.validator.js';

@Injectable()
export class MunicipalitiesService {
  private readonly logger = new Logger(MunicipalitiesService.name);

  /**
   * Receives the repository that performs database operations for
   * municipalities.
   * @param municipalitiesRepository - The municipality data repository
   */
  constructor(
    private readonly municipalitiesRepository: MunicipalitiesRepository,
  ) {}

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
   * Validates the contact details and address and checks that the municipality
   * exists before updating it. Returns the saved record.
   * @param id - The municipality identifier
   * @param data - The submitted contact details and address
   * @returns The saved municipality with its address
   */
  async update(
    id: number,
    data: UpdateMunicipalityDto,
  ): Promise<MunicipalityWithAddress> {
    validateUpdateMunicipality(data);

    const { municipality, changedFields } =
      await this.municipalitiesRepository.update(id, data);

    if (changedFields.length > 0) {
      const employeeNumber =
        process.env.NODE_ENV === 'production'
          ? null
          : process.env.MUNICIPALITY_DEMO_EMPLOYEE_NUMBER?.trim() || null;

      this.logger.log({
        municipalityId: municipality.id,
        employeeNumber,
        employeeNumberSource: employeeNumber ? 'mock' : 'unavailable',
        timestamp: new Date().toISOString(),
        type: 'municipality',
        change: 'updated',
        changedFields,
      });
    }

    return municipality;
  }
}
