import {
  BadRequestException,
  Body,
  Controller,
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
import type {
  ApplicationDecisionResponse,
  ApplicationDetailsResponse,
  ApplicationSummaryResponse,
} from './mappers/application.mapper.js';

@Controller('applications')
export class ApplicationsController {
  /**
   * Connects the caseworker review routes to the review service.
   * @param applicationsService - The application review service
   * @returns Nothing
   */
  constructor(private readonly applicationsService: ApplicationsService) {}

  /**
   * Lists applications visible to the authenticated user.
   * @param scope - Optional list scope, either all or mine
   * @returns Authorized application summaries
   */
  @Get()
  @RequireRoles({ actors: ['APPLICANT', 'CASE_WORKER', 'ADMINISTRATOR'] })
  findAll(
    @Query('scope') scope?: string,
  ): Promise<ApplicationSummary[] | ApplicationSummaryResponse[]> {
    if (scope === undefined && this.applicationsService.isCaseWorker()) {
      return this.applicationsService.findSubmitted();
    }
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
   * @param view - Explicit lookup view instead of the default caseworker review
   * @returns Authorized form values and editing permission
   */
  @Get(':id')
  @RequireRoles({ actors: ['APPLICANT', 'CASE_WORKER', 'ADMINISTRATOR'] })
  findOne(
    @Param('id') id: string,
    @Query('view') view?: string,
  ): Promise<ApplicationDetail | ApplicationDetailsResponse> {
    if (view !== 'lookup' && this.applicationsService.isCaseWorker()) {
      return this.applicationsService.findOne(id);
    }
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

  /**
   * Approves a submitted application.
   * @param caseNumber - The application's case number
   * @returns The application's new status
   */
  @Post(':caseNumber/approve')
  @RequireRoles({ actors: ['CASE_WORKER'] })
  approve(
    @Param('caseNumber') caseNumber: string,
  ): Promise<ApplicationDecisionResponse> {
    return this.applicationsService.approve(caseNumber);
  }

  /**
   * Rejects a submitted application.
   * @param caseNumber - The application's case number
   * @returns The application's new status
   */
  @Post(':caseNumber/reject')
  @RequireRoles({ actors: ['CASE_WORKER'] })
  reject(
    @Param('caseNumber') caseNumber: string,
  ): Promise<ApplicationDecisionResponse> {
    return this.applicationsService.reject(caseNumber);
  }
}
