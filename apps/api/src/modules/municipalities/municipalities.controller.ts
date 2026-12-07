import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CaseWorkersService } from '../case-workers/case-workers.service.js';
import { LocalDemoGuard } from '../case-workers/local-demo.guard.js';
import { CreateMunicipalityDto } from './dto/create-municipality.dto.js';
import { UpdateMunicipalityDto } from './dto/update-municipality.dto.js';
import type { MunicipalityWithAddress } from './municipalities.repository.js';
import { MunicipalitiesService } from './municipalities.service.js';

@UseGuards(LocalDemoGuard)
@Controller('municipalities')
export class MunicipalitiesController {
  /**
   * Connects the HTTP routes to the service that validates and saves
   * municipality details.
   * @param municipalitiesService - The municipality use-case service
   * @param caseWorkersService - The service that checks municipality access
   * @returns Nothing
   */
  constructor(
    private readonly municipalitiesService: MunicipalitiesService,
    private readonly caseWorkersService: CaseWorkersService,
  ) {}

  /**
   * Returns the superuser’s municipality and address for the ID in the route.
   * Returns HTTP 404 for municipality IDs outside the superuser’s scope.
   * @param id - The municipality identifier
   * @returns The authorized municipality with its address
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
   * @param data - Municipality fields from the request body.
   * @returns The newly created municipality and its address.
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
   * @param id - The municipality identifier
   * @param data - The submitted contact details and address
   * @returns The saved municipality with its address
   */
  @Patch(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() data: UpdateMunicipalityDto,
  ): Promise<MunicipalityWithAddress> {
    const employeeNumber =
      await this.caseWorkersService.requireOwnMunicipality(id);
    return this.municipalitiesService.update(id, data, employeeNumber);
  }
}
