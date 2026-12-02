import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { CaseWorkersService } from '../case-workers/case-workers.service.js';
import { CreateMunicipalityDto } from './dto/create-municipality.dto.js';
import { UpdateMunicipalityDto } from './dto/update-municipality.dto.js';
import type { MunicipalityWithAddress } from './municipalities.repository.js';
import { MunicipalitiesService } from './municipalities.service.js';

@Controller('municipalities')
export class MunicipalitiesController {
  /**
   * Connects the HTTP routes to the service that validates and saves
   * municipality details.
   */
  constructor(
    private readonly municipalitiesService: MunicipalitiesService,
    private readonly caseWorkersService: CaseWorkersService,
  ) {}

  /**
   * Returns the superuser’s municipality and address for the ID in the route.
   * Returns HTTP 404 for municipality IDs outside the superuser’s scope.
   */
  @Get(':id')
  async findById(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<MunicipalityWithAddress> {
    await this.caseWorkersService.requireOwnMunicipality(id);
    return this.municipalitiesService.findById(id);
  }

  /**
   * Creates a municipality and its address from the request body. The service
   * validates the input before saving.
   */
  @Post()
  create(
    @Body() data: CreateMunicipalityDto,
  ): Promise<MunicipalityWithAddress> {
    return this.municipalitiesService.create(data);
  }

  /**
   * Updates the contact details and address of the superuser’s municipality.
   * Returns the saved municipality details.
   */
  @Patch(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() data: UpdateMunicipalityDto,
  ): Promise<MunicipalityWithAddress> {
    await this.caseWorkersService.requireOwnMunicipality(id);
    return this.municipalitiesService.update(id, data);
  }
}
