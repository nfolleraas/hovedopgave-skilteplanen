import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { AuthorizationService } from '../security/authorization/authorization.service.js';
import { RequireRoles } from '../security/authorization/require-roles.decorator.js';
import type {
  AssignedApplication,
  CaseNotification,
  CaseWorkerDetails,
} from './case-workers.repository.js';
import { CaseWorkersService } from './case-workers.service.js';
import { CreateCaseWorkerDto } from './dto/create-case-worker.dto.js';
import { UpdateCaseWorkerDto } from './dto/update-case-worker.dto.js';
import { UpdateCaseWorkerProfileDto } from './dto/update-case-worker-profile.dto.js';

@RequireRoles({ actors: ['CASE_WORKER'], municipalSuperuser: true })
@Controller('case-workers')
export class CaseWorkersController {
  constructor(
    private readonly service: CaseWorkersService,
    private readonly authorization: AuthorizationService,
  ) {}

  @Get('me')
  @RequireRoles({ actors: ['CASE_WORKER'] })
  @Header('Cache-Control', 'no-store')
  getProfile(): Promise<CaseWorkerDetails> {
    return this.service.getProfile(this.authorization.principal());
  }

  @Patch('me')
  @RequireRoles({ actors: ['CASE_WORKER'] })
  @Header('Cache-Control', 'no-store')
  updateProfile(
    @Body() data: UpdateCaseWorkerProfileDto,
  ): Promise<CaseWorkerDetails> {
    return this.service.updateProfile(this.authorization.principal(), data);
  }

  /**
   * Returns read-only details for an assigned application.
   * @param municipalityId - The dashboard municipality
   * @param uuid - The notification identifier
   * @returns The application visible to the acting worker
   */
  @Get('notifications/:municipalityId/:uuid/application')
  @RequireRoles({ actors: ['CASE_WORKER'] })
  @Header('Cache-Control', 'no-store')
  async assignedApplication(
    @Param('municipalityId', ParseIntPipe) municipalityId: number,
    @Param('uuid') uuid: string,
  ): Promise<AssignedApplication> {
    return this.service.assignedApplication(
      this.authorization.principal().subject,
      municipalityId,
      uuid,
    );
  }

  /**
   * Lists the acting caseworker's notifications.
   * @param municipalityId - The dashboard municipality
   * @returns Notifications ordered by date
   */
  @Get('notifications/:municipalityId')
  @RequireRoles({ actors: ['CASE_WORKER'] })
  @Header('Cache-Control', 'no-store')
  async notifications(
    @Param('municipalityId', ParseIntPipe) municipalityId: number,
  ): Promise<CaseNotification[]> {
    return this.service.notifications(
      this.authorization.principal().subject,
      municipalityId,
    );
  }

  /**
   * Marks an opened notification as read.
   * @param municipalityId - The dashboard municipality
   * @param uuid - The opened notification
   * @returns Nothing
   */
  @Patch('notifications/:municipalityId/:uuid/read')
  @RequireRoles({ actors: ['CASE_WORKER'] })
  @HttpCode(HttpStatus.NO_CONTENT)
  async markRead(
    @Param('municipalityId', ParseIntPipe) municipalityId: number,
    @Param('uuid') uuid: string,
  ): Promise<void> {
    await this.service.markRead(
      this.authorization.principal().subject,
      municipalityId,
      uuid,
    );
  }

  /**
   * Lists caseworkers in the signed-in superuser’s municipality.
   * @returns The caseworkers in the superuser’s municipality
   */
  @Get()
  async findAll(): Promise<CaseWorkerDetails[]> {
    return this.service.findAll(this.authorization.principal().subject);
  }

  /**
   * Retrieves one caseworker in the signed-in superuser’s municipality.
   * @param employeeNumber - The selected caseworker’s employee number
   * @returns The selected caseworker
   */
  @Get(':employeeNumber')
  async findOne(
    @Param('employeeNumber') employeeNumber: string,
  ): Promise<CaseWorkerDetails> {
    return this.service.findOne(
      this.authorization.principal().subject,
      employeeNumber,
    );
  }

  /**
   * Creates a caseworker in the signed-in superuser’s municipality.
   * @param data - The submitted caseworker details
   * @returns The created caseworker
   */
  @Post()
  async create(@Body() data: CreateCaseWorkerDto): Promise<CaseWorkerDetails> {
    return this.service.create(this.authorization.principal().subject, data);
  }

  /**
   * Updates a caseworker by their immutable employee number.
   * @param employeeNumber - The selected caseworker’s employee number
   * @param data - The submitted caseworker details
   * @returns The updated caseworker
   */
  @Patch(':employeeNumber')
  async update(
    @Param('employeeNumber') employeeNumber: string,
    @Body() data: UpdateCaseWorkerDto,
  ): Promise<CaseWorkerDetails> {
    return this.service.update(
      this.authorization.principal().subject,
      employeeNumber,
      data,
    );
  }

  /**
   * Deletes the selected caseworker and releases their assigned cases.
   * @param employeeNumber - The selected caseworker’s employee number
   * @returns Nothing
   */
  @Delete(':employeeNumber')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@Param('employeeNumber') employeeNumber: string): Promise<void> {
    await this.service.delete(
      this.authorization.principal().subject,
      employeeNumber,
    );
  }
}
