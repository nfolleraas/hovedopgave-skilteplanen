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
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../security/auth-request.types.js';
import { RequireRoles } from '../security/authorization/require-roles.decorator.js';
import type { ApplicationReader } from './application-reader.js';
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

  /**
   * Adapts the verified principal to the application reader contract.
   * @param request - The current authenticated request
   * @returns The applicant or caseworker identity used for scoped reads
   */
  private reader(request: AuthenticatedRequest): ApplicationReader {
    const principal = request.principal;
    if (principal?.actor === 'APPLICANT')
      return { applicantId: principal.subject };
    if (principal?.actor === 'CASE_WORKER')
      return { employeeNumber: principal.subject };
    return {};
  }

  @Post()
  @RequireRoles({ actors: ['APPLICANT', 'ADMINISTRATOR'] })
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
  @RequireRoles({ actors: ['APPLICANT', 'CASE_WORKER', 'ADMINISTRATOR'] })
  findAll(
    @Req() request: AuthenticatedRequest,
    @Query('scope') scope?: string,
  ): Promise<ApplicationSummary[]> {
    return this.applicationsService.list(
      this.reader(request),
      scope === 'mine',
    );
  }

  /**
   * Returns scope choices available to the authenticated user.
   * @param request - The authenticated request
   * @returns The user's allowed application scopes
   */
  @Get('scopes')
  @RequireRoles({ actors: ['APPLICANT', 'CASE_WORKER', 'ADMINISTRATOR'] })
  scopes(@Req() request: AuthenticatedRequest): Promise<ApplicationScope[]> {
    return this.applicationsService.scopes(this.reader(request));
  }

  /**
   * Loads a visible application for inspection or owner editing.
   * @param request - The authenticated request
   * @param id - The application case number
   * @returns Authorized form values and editing permission
   */
  @Get(':id')
  @RequireRoles({ actors: ['APPLICANT', 'CASE_WORKER', 'ADMINISTRATOR'] })
  findOne(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
  ): Promise<ApplicationDetail> {
    return this.applicationsService.detail(this.reader(request), id);
  }

  /**
   * Saves the owner's unfinished corrections.
   * @param request - The authenticated request
   * @param id - The application case number
   * @param input - Untrusted form values
   * @returns The saved application identity
   */
  @Patch(':id/revision')
  @RequireRoles({ actors: ['APPLICANT'] })
  saveRevision(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() input: unknown,
  ): Promise<ApplicationIdentity> {
    return this.applicationsService.saveRevision(
      this.reader(request),
      id,
      input,
    );
  }

  /**
   * Resubmits the owner's corrected application.
   * @param request - The authenticated request
   * @param id - The application case number
   * @param input - Untrusted submission values
   * @returns The submitted application identity
   */
  @Post(':id/resubmit')
  @RequireRoles({ actors: ['APPLICANT'] })
  resubmit(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() input: unknown,
  ): Promise<ApplicationIdentity> {
    return this.applicationsService.resubmit(this.reader(request), id, input);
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
