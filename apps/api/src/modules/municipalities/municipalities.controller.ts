import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import type { CaseWorkerDetails } from '../case-workers/case-workers.repository.js';
import { CaseWorkersService } from '../case-workers/case-workers.service.js';
import { CreateCaseWorkerDto } from '../case-workers/dto/create-case-worker.dto.js';
import { LocalDemoGuard } from '../case-workers/local-demo.guard.js';
import { CreateMunicipalityDto } from './dto/create-municipality.dto.js';
import { UpdateMunicipalityDto } from './dto/update-municipality.dto.js';
import type {
  MunicipalityChoice,
  MunicipalityWithAddress,
} from './municipalities.repository.js';
import { MunicipalitiesService } from './municipalities.service.js';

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
   * Returns the public municipality choices used by application forms.
   * @returns Municipality names and identifiers in Danish alphabetical order
   */
  @Get()
  findAll(): Promise<MunicipalityChoice[]> {
    return this.municipalitiesService.findAll();
  }

  /**
   * Lists municipalities eligible for first superuser setup in local development.
   * @param request - The incoming development browser request
   * @returns Municipality names and identifiers for the setup picker
   */
  @UseGuards(LocalDemoGuard)
  @Get('first-superuser/municipalities')
  findMunicipalitiesWithoutSuperUser(
    @Req() request: Request,
  ): Promise<MunicipalityChoice[]> {
    this.requireLocalSuperUserSetup(request);
    return this.municipalitiesService.findAll(true);
  }

  /**
   * Returns the superuser’s municipality and address for the ID in the route.
   * Returns HTTP 404 for municipality IDs outside the superuser’s scope.
   * @param id - The municipality identifier
   * @returns The authorized municipality with its address
   */
  @UseGuards(LocalDemoGuard)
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
  @UseGuards(LocalDemoGuard)
  @Post()
  create(
    @Body() data: CreateMunicipalityDto,
  ): Promise<MunicipalityWithAddress> {
    return this.municipalitiesService.create(data);
  }

  /**
   * Creates the first superuser in explicitly enabled local development.
   * @param id - The municipality receiving its first superuser
   * @param data - The submitted caseworker information
   * @param request - The incoming development browser request
   * @returns The created superuser without password data
   */
  @UseGuards(LocalDemoGuard)
  @Post(':id/first-superuser')
  createFirstSuperUser(
    @Param('id', ParseIntPipe) id: number,
    @Body() data: CreateCaseWorkerDto,
    @Req() request: Request,
  ): Promise<CaseWorkerDetails> {
    this.requireLocalSuperUserSetup(request);
    return this.caseWorkersService.createFirstSuperUser(id, data);
  }

  /**
   * Updates the contact details and address of the superuser’s municipality.
   * Returns the saved municipality details.
   * @param id - The municipality identifier
   * @param data - The submitted contact details and address
   * @returns The saved municipality with its address
   */
  @UseGuards(LocalDemoGuard)
  @Patch(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() data: UpdateMunicipalityDto,
  ): Promise<MunicipalityWithAddress> {
    const employeeNumber =
      await this.caseWorkersService.requireOwnMunicipality(id);
    return this.municipalitiesService.update(id, data, employeeNumber);
  }

  /**
   * Restricts first superuser setup to a same-origin local development request.
   * @param request - The incoming development browser request
   * @returns Nothing
   */
  private requireLocalSuperUserSetup(request: Request): void {
    const host = request.get('host');
    if (
      process.env.NODE_ENV !== 'development' ||
      process.env.ENABLE_LOCAL_FIRST_SUPERUSER !== 'true' ||
      request.get('sec-fetch-site') !== 'same-origin' ||
      !host ||
      (request.method === 'POST' &&
        request.get('origin') !== `http://${host}`) ||
      request.get('forwarded') ||
      Object.keys(request.headers).some(
        /**
         * Detects requests forwarded through an external proxy.
         * @param header - The incoming HTTP header name
         * @returns Whether the header identifies a forwarding proxy
         */
        (header) => header.startsWith('x-forwarded-'),
      )
    ) {
      throw new NotFoundException('Local superuser creation is unavailable');
    }
  }
}
