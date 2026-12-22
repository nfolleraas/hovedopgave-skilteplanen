import { Controller, Get, Param, Post } from '@nestjs/common';
import { RequireRoles } from '../security/authorization/require-roles.decorator.js';
import { ApplicationsService } from './applications.service.js';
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
   * Lists submitted, approved and rejected applications.
   * @returns The submitted applications
   */
  @Get()
  @RequireRoles({ actors: ['CASE_WORKER'] })
  findSubmitted(): Promise<ApplicationSummaryResponse[]> {
    return this.applicationsService.findSubmitted();
  }

  /**
   * Loads one submitted application for review.
   * @param caseNumber - The application's case number
   * @returns The application details
   */
  @Get(':caseNumber')
  @RequireRoles({ actors: ['CASE_WORKER'] })
  findOne(
    @Param('caseNumber') caseNumber: string,
  ): Promise<ApplicationDetailsResponse> {
    return this.applicationsService.findOne(caseNumber);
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
