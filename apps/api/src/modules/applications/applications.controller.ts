import { Controller, Get, Param, Post } from '@nestjs/common';
import { ApplicationsService } from './applications.service.js';
import type {
  ApplicationDecisionResponse,
  ApplicationDetailsResponse,
  ApplicationSummaryResponse,
} from './mappers/application.mapper.js';

// TODO: Limit these routes to signed-in caseworkers when login exists.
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
  findSubmitted(): Promise<ApplicationSummaryResponse[]> {
    return this.applicationsService.findSubmitted();
  }

  /**
   * Loads one submitted application for review.
   * @param caseNumber - The application's case number
   * @returns The application details
   */
  @Get(':caseNumber')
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
  reject(
    @Param('caseNumber') caseNumber: string,
  ): Promise<ApplicationDecisionResponse> {
    return this.applicationsService.reject(caseNumber);
  }
}
