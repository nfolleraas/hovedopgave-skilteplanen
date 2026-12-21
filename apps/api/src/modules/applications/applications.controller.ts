import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApplicationAuthGuard } from './application-auth.guard.js';
import type { AuthenticatedApplicationRequest } from './application-reader.js';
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
@UseGuards(ApplicationAuthGuard)
export class ApplicationsController {
  constructor(private readonly applicationsService: ApplicationsService) {}

  @Post()
  create(@Body() createApplicationDto: CreateApplicationDto): string {
    return this.applicationsService.create(createApplicationDto);
  }

  /**
   * Lists applications visible to the authenticated user.
   * @param request - The authenticated request
   * @param scope - Optional own-application scope
   * @returns Authorized application summaries
   */
  @Get()
  findAll(
    @Req() request: AuthenticatedApplicationRequest,
    @Query('scope') scope?: string,
  ): Promise<ApplicationSummary[]> {
    return this.applicationsService.list(request.user, scope === 'mine');
  }

  /**
   * Returns scope choices available to the authenticated user.
   * @param request - The authenticated request
   * @returns The user's allowed application scopes
   */
  @Get('scopes')
  scopes(
    @Req() request: AuthenticatedApplicationRequest,
  ): Promise<ApplicationScope[]> {
    return this.applicationsService.scopes(request.user);
  }

  /**
   * Loads a visible application for inspection or owner editing.
   * @param request - The authenticated request
   * @param id - The application case number
   * @returns Authorized form values and editing permission
   */
  @Get(':id')
  findOne(
    @Req() request: AuthenticatedApplicationRequest,
    @Param('id') id: string,
  ): Promise<ApplicationDetail> {
    return this.applicationsService.detail(request.user, id);
  }

  /**
   * Saves the owner's unfinished corrections.
   * @param request - The authenticated request
   * @param id - The application case number
   * @param input - Untrusted form values
   * @returns The saved application identity
   */
  @Patch(':id/revision')
  saveRevision(
    @Req() request: AuthenticatedApplicationRequest,
    @Param('id') id: string,
    @Body() input: unknown,
  ): Promise<ApplicationIdentity> {
    return this.applicationsService.saveRevision(request.user, id, input);
  }

  /**
   * Resubmits the owner's corrected application.
   * @param request - The authenticated request
   * @param id - The application case number
   * @param input - Untrusted submission values
   * @returns The submitted application identity
   */
  @Post(':id/resubmit')
  resubmit(
    @Req() request: AuthenticatedApplicationRequest,
    @Param('id') id: string,
    @Body() input: unknown,
  ): Promise<ApplicationIdentity> {
    return this.applicationsService.resubmit(request.user, id, input);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() updateApplicationDto: UpdateApplicationDto,
  ): string {
    return this.applicationsService.update(+id, updateApplicationDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string): string {
    return this.applicationsService.remove(+id);
  }
}
