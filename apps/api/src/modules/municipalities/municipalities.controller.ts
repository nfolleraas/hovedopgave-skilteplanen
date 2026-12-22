import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import type { CaseWorkerDetails } from '../case-workers/case-workers.repository.js';
import { CaseWorkersService } from '../case-workers/case-workers.service.js';
import { CreateCaseWorkerDto } from '../case-workers/dto/create-case-worker.dto.js';
import { UpdateCaseWorkerDto } from '../case-workers/dto/update-case-worker.dto.js';
import { AuthorizationService } from '../security/authorization/authorization.service.js';
import type { MunicipalityManager } from '../security/authorization/authorization.types.js';
import { RequireRoles } from '../security/authorization/require-roles.decorator.js';
import { Public } from '../security/decorators/public.decorator.js';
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
   * @param caseWorkersService - Creates the first municipal superuser.
   * @param authorization - Resolves the current principal.
   * @returns Nothing
   */
  constructor(
    private readonly municipalitiesService: MunicipalitiesService,
    private readonly authorization: AuthorizationService,
    private readonly caseWorkersService: CaseWorkersService,
  ) {}

  /**
   * Returns the public municipality choices used by application forms.
   * @returns Municipality names and identifiers in Danish alphabetical order
   */
  @Public()
  @Get()
  findAll(): Promise<MunicipalityChoice[]> {
    return this.municipalitiesService.findAll();
  }

  /**
   * Returns a municipality to an administrator or its own superuser.
   * @param id - The requested municipality identifier.
   * @returns The authorized municipality with its address.
   */
  @RequireRoles({ actors: ['CASE_WORKER', 'ADMINISTRATOR'] })
  @Get(':id')
  findById(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<MunicipalityWithAddress> {
    this.requireManager(id);
    return this.municipalitiesService.findById(id);
  }

  /**
   * Lists the selected municipality's caseworkers for an administrator.
   * @param id - The municipality selected in the route.
   * @returns The caseworkers belonging to that municipality.
   */
  @RequireRoles({ actors: ['ADMINISTRATOR'] })
  @Header('Cache-Control', 'no-store')
  @Get(':id/case-workers')
  async listCaseWorkers(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<CaseWorkerDetails[]> {
    await this.municipalitiesService.findById(id);
    return this.caseWorkersService.listByMunicipality(id);
  }

  @RequireRoles({ actors: ['ADMINISTRATOR'] })
  @Post(':id/case-workers')
  createCaseWorker(
    @Param('id', ParseIntPipe) id: number,
    @Body() data: CreateCaseWorkerDto,
  ): Promise<CaseWorkerDetails> {
    return this.caseWorkersService.create(this.requireManager(id), data);
  }

  @RequireRoles({ actors: ['ADMINISTRATOR'] })
  @Patch(':id/case-workers/:employeeNumber')
  updateCaseWorker(
    @Param('id', ParseIntPipe) id: number,
    @Param('employeeNumber') employeeNumber: string,
    @Body() data: UpdateCaseWorkerDto,
  ): Promise<CaseWorkerDetails> {
    return this.caseWorkersService.update(
      this.requireManager(id),
      employeeNumber,
      data,
    );
  }

  @RequireRoles({ actors: ['ADMINISTRATOR'] })
  @Delete(':id/case-workers/:employeeNumber')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteCaseWorker(
    @Param('id', ParseIntPipe) id: number,
    @Param('employeeNumber') employeeNumber: string,
  ): Promise<void> {
    return this.caseWorkersService.delete(
      this.requireManager(id),
      employeeNumber,
    );
  }

  /**
   * Creates a municipality and its address from the request body. The service
   * validates the input before saving.
   * @param data - Municipality fields from the request body.
   * @returns The newly created municipality and its address.
   */
  @RequireRoles({ actors: ['ADMINISTRATOR'] })
  @Post()
  create(
    @Body() data: CreateMunicipalityDto,
  ): Promise<MunicipalityWithAddress> {
    return this.municipalitiesService.create(data);
  }

  /**
   * Creates the first superuser as an administrator.
   * @param id - The municipality receiving its first superuser
   * @param data - The submitted caseworker information
   * @returns The created superuser without password data
   */
  @RequireRoles({ actors: ['ADMINISTRATOR'] })
  @Post(':id/first-superuser')
  createFirstSuperUser(
    @Param('id', ParseIntPipe) id: number,
    @Body() data: CreateCaseWorkerDto,
  ): Promise<CaseWorkerDetails> {
    return this.caseWorkersService.createFirstSuperUser(
      id,
      data,
      this.authorization.principal().subject,
    );
  }

  /**
   * Updates the contact details and address of an authorized municipality.
   * Returns the saved municipality details.
   * @param id - The municipality identifier
   * @param data - The submitted contact details and address
   * @returns The saved municipality with its address
   */
  @RequireRoles({ actors: ['CASE_WORKER', 'ADMINISTRATOR'] })
  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() data: UpdateMunicipalityDto,
  ): Promise<MunicipalityWithAddress> {
    return this.municipalitiesService.update(id, data, this.requireManager(id));
  }

  /**
   * Allows administrators across municipalities and superusers within their own.
   * @param id - Municipality requested by the caller.
   * @returns The verified manager for this municipality.
   */
  private requireManager(id: number): MunicipalityManager {
    const principal = this.authorization.principal();
    if (principal.actor === 'ADMINISTRATOR')
      return { administratorId: principal.subject, municipalityId: id };
    if (principal.actor !== 'CASE_WORKER' || !principal.isSuperUser)
      throw new ForbiddenException();
    if (principal.municipalityId !== id)
      throw new NotFoundException('Kommunen blev ikke fundet');
    return principal.subject;
  }
}
