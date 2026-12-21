import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Logger,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { MaterialType } from '../../generated/prisma/enums.js';
import { ApplicationAuthGuard } from '../applications/application-auth.guard.js';
import type { AuthenticatedApplicationRequest } from '../applications/application-reader.js';
import { RoadPermitService } from './road-permit.service.js';
import { roadPermitTrafficChanges } from './road-permit-options.js';

@Controller('road-permit')
export class RoadPermitController {
  /** Receives the road-permit service used by the HTTP handlers. */
  constructor(private readonly roadPermitService: RoadPermitService) {}
  private readonly logger = new Logger(RoadPermitController.name);

  /**
   * Requires an authenticated applicant for draft operations.
   * @param request - The authenticated request
   * @returns The applicant ID
   */
  private applicantId(request: AuthenticatedApplicationRequest): string {
    const id = request.user?.applicantId;
    if (typeof id !== 'string' || !id.trim()) {
      throw new ForbiddenException('Kun ansøgere kan tilgå kladder.');
    }
    return id;
  }

  /**
   * Creates a draft for the authenticated applicant.
   * @param request - The authenticated request
   * @returns The new draft identity
   */
  @UseGuards(ApplicationAuthGuard)
  @Post()
  create(@Req() request: AuthenticatedApplicationRequest) {
    return this.roadPermitService.create(this.applicantId(request));
  }

  /**
   * Submits the authenticated applicant's draft.
   * @param request - The authenticated request
   * @param id - The draft case number
   * @param dto - The untrusted submission
   * @returns The submitted application identity
   */
  @UseGuards(ApplicationAuthGuard)
  @Post(':id/submit')
  async submit(
    @Req() request: AuthenticatedApplicationRequest,
    @Param('id') id: string,
    @Body() dto: unknown,
  ) {
    try {
      const application = await this.roadPermitService.submit(id, dto, {
        draftOwnerId: this.applicantId(request),
      });
      this.logger.log(`Road permit submitted ${application.caseNumber}`);
      return application;
    } catch (error) {
      this.logger.error('Road permit submission failed');
      throw error;
    }
  }

  /**
   * Lists the authenticated applicant's drafts in development.
   * @param request - The authenticated request
   * @returns The applicant's draft summaries
   */
  @UseGuards(ApplicationAuthGuard)
  @Get('drafts')
  findAll(@Req() request: AuthenticatedApplicationRequest) {
    if (process.env.NODE_ENV !== 'development') throw new NotFoundException();
    return this.roadPermitService.findAll(this.applicantId(request));
  }

  /** Lists the material types accepted by the Prisma schema. */
  @Get('material-types')
  getMaterialTypes() {
    return Object.values(MaterialType);
  }

  /** Lists the traffic changes available in the road-permit form. */
  @Get('traffic-changes')
  getTrafficChanges() {
    return roadPermitTrafficChanges;
  }

  /**
   * Loads the authenticated applicant's draft.
   * @param request - The authenticated request
   * @param id - The draft case number
   * @returns The draft snapshot
   */
  @UseGuards(ApplicationAuthGuard)
  @Get(':id')
  findOne(
    @Req() request: AuthenticatedApplicationRequest,
    @Param('id') id: string,
  ) {
    return this.roadPermitService.findOne(id, this.applicantId(request));
  }

  /**
   * Saves the authenticated applicant's draft.
   * @param request - The authenticated request
   * @param id - The draft case number
   * @param updateRoadPermitDto - The untrusted snapshot
   * @returns The saved draft identity
   */
  @UseGuards(ApplicationAuthGuard)
  @Patch(':id')
  update(
    @Req() request: AuthenticatedApplicationRequest,
    @Param('id') id: string,
    @Body() updateRoadPermitDto: unknown,
  ) {
    return this.roadPermitService.update(
      id,
      updateRoadPermitDto,
      this.applicantId(request),
    );
  }

  /** Passes the numeric route ID to the service for removal. */
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.roadPermitService.remove(+id);
  }
}
