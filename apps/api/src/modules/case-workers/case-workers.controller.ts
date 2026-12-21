import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import type {
  AssignedApplication,
  CaseNotification,
  CaseWorkerDetails,
} from './case-workers.repository.js';
import { CaseWorkersService } from './case-workers.service.js';
import { CreateCaseWorkerDto } from './dto/create-case-worker.dto.js';
import { UpdateCaseWorkerDto } from './dto/update-case-worker.dto.js';
import { LocalDemoGuard } from './local-demo.guard.js';

@UseGuards(LocalDemoGuard)
@Controller('case-workers')
export class CaseWorkersController {
  /**
   * Connects the caseworker routes to the use-case service.
   * @param service - The caseworker use-case service
   * @returns Nothing
   */
  constructor(private readonly service: CaseWorkersService) {}

  /**
   * Returns read-only details for an assigned application.
   * @param municipalityId - The dashboard municipality
   * @param uuid - The notification identifier
   * @returns The application visible to the acting worker
   */
  @Get('notifications/:municipalityId/:uuid/application')
  async assignedApplication(
    @Param('municipalityId', ParseIntPipe) municipalityId: number,
    @Param('uuid') uuid: string,
  ): Promise<AssignedApplication> {
    return this.service.assignedApplication(municipalityId, uuid);
  }

  /**
   * Lists the acting caseworker's notifications.
   * @param municipalityId - The dashboard municipality
   * @returns Notifications ordered by date
   */
  @Get('notifications/:municipalityId')
  async notifications(
    @Param('municipalityId', ParseIntPipe) municipalityId: number,
  ): Promise<CaseNotification[]> {
    return this.service.notifications(municipalityId);
  }

  /**
   * Marks an opened notification as read.
   * @param municipalityId - The dashboard municipality
   * @param uuid - The opened notification
   * @returns Nothing
   */
  @Patch('notifications/:municipalityId/:uuid/read')
  @HttpCode(HttpStatus.NO_CONTENT)
  async markRead(
    @Param('municipalityId', ParseIntPipe) municipalityId: number,
    @Param('uuid') uuid: string,
  ): Promise<void> {
    await this.service.markRead(municipalityId, uuid);
  }

  /**
   * Lists caseworkers in the configured superuser’s municipality.
   * @returns The caseworkers in the superuser’s municipality
   */
  @Get()
  async findAll(): Promise<CaseWorkerDetails[]> {
    return this.service.findAll(this.service.resolveDemoActor());
  }

  /**
   * Retrieves one caseworker in the configured superuser’s municipality.
   * @param employeeNumber - The selected caseworker’s employee number
   * @returns The selected caseworker
   */
  @Get(':employeeNumber')
  async findOne(
    @Param('employeeNumber') employeeNumber: string,
  ): Promise<CaseWorkerDetails> {
    return this.service.findOne(
      this.service.resolveDemoActor(),
      employeeNumber,
    );
  }

  /**
   * Creates a caseworker in the configured superuser’s municipality.
   * @param data - The submitted caseworker details
   * @returns The created caseworker
   */
  @Post()
  async create(@Body() data: CreateCaseWorkerDto): Promise<CaseWorkerDetails> {
    return this.service.create(this.service.resolveDemoActor(), data);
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
      this.service.resolveDemoActor(),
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
    await this.service.delete(this.service.resolveDemoActor(), employeeNumber);
  }
}
