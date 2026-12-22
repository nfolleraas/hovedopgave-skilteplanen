import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { RequireRoles } from '../security/authorization/require-roles.decorator.js';
import type { ApplicationSummary } from './applications.repository.js';
import {
  type ApplicationDetail,
  type ApplicationIdentity,
  type ApplicationScope,
  ApplicationsService,
} from './applications.service.js';
import { CreateApplicationDto } from './dto/create-application.dto.js';
import { UpdateApplicationDto } from './dto/update-application.dto.js';

@Controller('applications')
export class ApplicationsController {
  constructor(private readonly applicationsService: ApplicationsService) {}

  @Post()
  @RequireRoles({ actors: ['APPLICANT', 'ADMINISTRATOR'] })
  create(@Body() createApplicationDto: CreateApplicationDto): string {
    return this.applicationsService.create(createApplicationDto);
  }

  /**
   * Lists applications visible to the authenticated user.
   * @param scope - Optional list scope, either all or mine
   * @returns Authorized application summaries
   */
  @Get()
  @RequireRoles({ actors: ['APPLICANT', 'CASE_WORKER', 'ADMINISTRATOR'] })
  findAll(@Query('scope') scope?: string): Promise<ApplicationSummary[]> {
    if (scope !== undefined && scope !== 'all' && scope !== 'mine') {
      throw new BadRequestException('scope must be either all or mine.');
    }
    return this.applicationsService.list(scope === 'mine');
  }

  /**
   * Returns scope choices available to the authenticated user.
   * @returns The user's allowed application scopes
   */
  @Get('scopes')
  @RequireRoles({ actors: ['APPLICANT', 'CASE_WORKER', 'ADMINISTRATOR'] })
  scopes(): Promise<ApplicationScope[]> {
    return this.applicationsService.scopes();
  }

  /**
   * Loads a visible application for inspection or owner editing.
   * @param id - The application case number
   * @returns Authorized form values and editing permission
   */
  @Get(':id')
  @RequireRoles({ actors: ['APPLICANT', 'CASE_WORKER', 'ADMINISTRATOR'] })
  findOne(@Param('id') id: string): Promise<ApplicationDetail> {
    return this.applicationsService.detail(id);
  }

  /**
   * Saves the owner's unfinished corrections.
   * @param id - The application case number
   * @param input - Untrusted form values
   * @returns The saved application identity
   */
  @Patch(':id/revision')
  @RequireRoles({ actors: ['APPLICANT'] })
  saveRevision(
    @Param('id') id: string,
    @Body() input: unknown,
  ): Promise<ApplicationIdentity> {
    return this.applicationsService.saveRevision(id, input);
  }

  /**
   * Resubmits the owner's corrected application.
   * @param id - The application case number
   * @param input - Untrusted submission values
   * @returns The submitted application identity
   */
  @Post(':id/resubmit')
  @RequireRoles({ actors: ['APPLICANT'] })
  resubmit(
    @Param('id') id: string,
    @Body() input: unknown,
  ): Promise<ApplicationIdentity> {
    return this.applicationsService.resubmit(id, input);
  }

  @Patch(':id')
  @RequireRoles({ actors: ['APPLICANT', 'ADMINISTRATOR'] })
  update(
    @Param('id') id: string,
    @Body() updateApplicationDto: UpdateApplicationDto,
  ): string {
    return this.applicationsService.update(+id, updateApplicationDto);
  }

  @Delete(':id')
  @RequireRoles({ actors: ['APPLICANT', 'ADMINISTRATOR'] })
  remove(@Param('id') id: string): string {
    return this.applicationsService.remove(+id);
  }
}
