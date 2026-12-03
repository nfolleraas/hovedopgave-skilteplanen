import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
} from '@nestjs/common';
import { AllowAnyAuthenticated } from '../security/decorators/allow-any-authenticated.decorator.js';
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
   * Handles requests to read the configured development profile.
   *
   * @returns The editable fields of the active applicant.
   */
  @Get('profile')
  @AllowAnyAuthenticated()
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
  @AllowAnyAuthenticated()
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
