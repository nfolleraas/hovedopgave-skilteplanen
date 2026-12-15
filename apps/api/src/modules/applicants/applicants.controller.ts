import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Patch,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { Response } from 'express';
import { AUTH_CONFIG, type AuthConfig } from '../../config/auth.config.js';
import { setSessionCookies } from '../security/auth-cookie.utils.js';
import type { AuthenticatedRequest } from '../security/auth-request.types.js';
import { AuthorizationService } from '../security/authorization/authorization.service.js';
import { RequireRoles } from '../security/authorization/require-roles.decorator.js';
import { AllowOnboarding } from '../security/decorators/allow-onboarding.decorator.js';
import { RefreshTokenService } from '../security/refresh-token/refresh-token.service.js';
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
   * @param authorization - Current request permissions.
   * @param refreshTokens - Service for issuing the completed applicant session.
   * @param config - The validated authentication and cookie configuration.
   * @returns The applicant controller.
   */
  constructor(
    private readonly applicantsService: ApplicantsService,
    private readonly authorization: AuthorizationService,
    private readonly refreshTokens: RefreshTokenService,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
  ) {}

  @Get('me')
  @RequireRoles({ actors: ['APPLICANT'] })
  @Header('Cache-Control', 'no-store')
  getProfile(): Promise<ApplicantProfile> {
    return this.applicantsService.getProfile(this.authorization.applicantId());
  }

  @Patch('me')
  @RequireRoles({ actors: ['APPLICANT'] })
  @Header('Cache-Control', 'no-store')
  updateProfile(@Body() data: UpdateApplicantDto): Promise<ApplicantProfile> {
    return this.applicantsService.updateProfile(
      this.authorization.applicantId(),
      data,
    );
  }

  /**
   * Handles requests to create a private or business applicant.
   *
   * @param data - Applicant and address fields from the request body.
   * @param request - The request carrying verified onboarding claims.
   * @param response - The response receiving the completed session cookies.
   * @returns Acknowledgment of the request regardless of contact uniqueness.
   */
  @Post()
  @AllowOnboarding()
  @HttpCode(HttpStatus.ACCEPTED)
  async createApplicant(
    @Body() data: CreateApplicantDto,
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ status: 'received' }> {
    const registrationId = request.auth?.pendingRegistrationId;
    if (!registrationId) {
      throw new UnauthorizedException('Registration is unavailable.');
    }

    const applicant = await this.applicantsService.createApplicant(
      data,
      registrationId,
    );
    if (applicant) {
      const session = await this.refreshTokens.issue({
        subject: applicant.uuid,
        actor: 'APPLICANT',
      });
      setSessionCookies(response, this.config, session);
    }
    return { status: 'received' };
  }
}
