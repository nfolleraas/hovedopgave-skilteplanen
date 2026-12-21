import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import type { AssignedApplication } from '../notification-fields.js';
import type { ApplicantNotification } from './applicants.repository.js';
import { ApplicantsService } from './applicants.service.js';
import type { ApplicantProfile } from './dto/applicant-profile.dto.js';
import { CreateApplicantDto } from './dto/create-applicant.dto.js';
import { UpdateApplicantDto } from './dto/update-applicant.dto.js';

@Controller('applicants')
export class ApplicantsController {
  /**
   * Creates the controller with its applicant service.
   *
   * @param applicantsService - Service that handles applicant operations.
   */
  constructor(private readonly applicantsService: ApplicantsService) {}

  /**
   * Lists updates for the current applicant.
   * @returns The newest updates first
   */
  @Get('notifications')
  @Header('Cache-Control', 'no-store')
  notifications(): Promise<ApplicantNotification[]> {
    return this.applicantsService.notifications();
  }

  /**
   * Opens the case associated with an update.
   * @param uuid - Notification identifier
   * @returns Read-only application details
   */
  @Get('notifications/:uuid/application')
  @Header('Cache-Control', 'no-store')
  notificationApplication(
    @Param('uuid') uuid: string,
  ): Promise<AssignedApplication> {
    return this.applicantsService.notificationApplication(uuid);
  }

  /**
   * Marks a notification as read.
   * @param uuid - Notification identifier
   * @returns Nothing
   */
  @Patch('notifications/:uuid/read')
  @HttpCode(HttpStatus.NO_CONTENT)
  markRead(@Param('uuid') uuid: string): Promise<void> {
    return this.applicantsService.markRead(uuid);
  }

  /**
   * Handles requests to read the configured development profile.
   *
   * @returns The editable fields of the active applicant.
   */
  @Get('profile')
  getProfile(): Promise<ApplicantProfile> {
    return this.applicantsService.getProfile();
  }

  /**
   * Handles requests to update the configured development profile.
   *
   * @param data - Untrusted profile fields from the request body.
   * @returns The saved profile fields.
   */
  @Patch('profile')
  updateProfile(@Body() data: UpdateApplicantDto): Promise<ApplicantProfile> {
    return this.applicantsService.updateProfile(data);
  }

  /**
   * Handles requests to create a private or business applicant.
   *
   * @param data - Applicant and address fields from the request body.
   * @returns Acknowledgment of the request regardless of contact uniqueness.
   */
  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  async createApplicant(
    @Body() data: CreateApplicantDto,
  ): Promise<{ status: 'received' }> {
    await this.applicantsService.createApplicant(data);
    return { status: 'received' };
  }
}
