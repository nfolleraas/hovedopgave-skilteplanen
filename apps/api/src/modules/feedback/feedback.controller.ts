import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { RequireRoles } from '../security/authorization/require-roles.decorator.js';
import { FindFeedbackQueryDto } from './dto/find-feedback-query.dto.js';
import { SendFeedbackDto } from './dto/send-feedback.dto.js';
import {
  type ApplicationFeedback,
  FeedbackService,
} from './feedback.service.js';

@Controller('feedback')
export class FeedbackController {
  /**
   * Creates the controller for feedback endpoints.
   * @param feedbackService - Service that handles feedback business rules
   */
  constructor(private readonly feedbackService: FeedbackService) {}

  /**
   * Finds a submitted application and the feedback on it.
   * @param query - Query with the ID of the application
   * @returns The application and its feedback
   */
  @Get()
  @RequireRoles({ actors: ['CASE_WORKER'] })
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
  @RequireRoles({ actors: ['CASE_WORKER'] })
  send(@Body() sendFeedbackDto: SendFeedbackDto): Promise<ApplicationFeedback> {
    return this.feedbackService.send(sendFeedbackDto);
  }
}
