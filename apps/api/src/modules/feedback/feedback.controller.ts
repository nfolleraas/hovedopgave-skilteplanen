import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { LocalDemoGuard } from '../case-workers/local-demo.guard.js';
import { FindFeedbackQueryDto } from './dto/find-feedback-query.dto.js';
import { SendFeedbackDto } from './dto/send-feedback.dto.js';
import {
  type ApplicationFeedback,
  FeedbackService,
} from './feedback.service.js';
import type { ApplicationSummaryResponse } from './mappers/feedback.mapper.js';

@Controller('feedback')
@UseGuards(LocalDemoGuard)
export class FeedbackController {
  /**
   * Creates the controller for feedback endpoints.
   * @param feedbackService - Service that handles feedback business rules
   */
  constructor(private readonly feedbackService: FeedbackService) {}

  /**
   * Lists the submitted applications a caseworker can read.
   * @returns The submitted applications
   */
  @Get('applications')
  findApplications(): Promise<ApplicationSummaryResponse[]> {
    return this.feedbackService.findApplications();
  }

  /**
   * Finds a submitted application and the feedback on it.
   * @param query - Query with the ID of the application
   * @returns The application and its feedback
   */
  @Get()
  findByApplication(
    @Query() query: FindFeedbackQueryDto,
  ): Promise<ApplicationFeedback> {
    return this.feedbackService.findByApplication(query.applicationId);
  }

  /**
   * Sends one or more comments to the applicant in one request.
   * @param sendFeedbackDto - The application ID and the comments to send
   * @returns The application with its new status and all of its feedback
   */
  @Post()
  send(@Body() sendFeedbackDto: SendFeedbackDto): Promise<ApplicationFeedback> {
    return this.feedbackService.send(sendFeedbackDto);
  }
}
