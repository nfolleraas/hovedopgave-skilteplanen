import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Logger,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { MaterialType, type Usage } from '../../generated/prisma/enums.js';
import type { AuthenticatedRequest } from '../security/auth-request.types.js';
import { RequireRoles } from '../security/authorization/require-roles.decorator.js';
import { RoadPermitService } from './road-permit.service.js';
import type { ApplicantChoice } from './road-permit.types.js';
import {
  type RoadPermitType,
  roadPermitTrafficChanges,
  usagesForPermit,
} from './road-permit-options.js';

@RequireRoles({ actors: ['APPLICANT', 'ADMINISTRATOR'] })
@Controller('road-permit')
export class RoadPermitController {
  /** Receives the road-permit service used by the HTTP handlers. */
  constructor(private readonly roadPermitService: RoadPermitService) {}
  private readonly logger = new Logger(RoadPermitController.name);

  /** Creates a blank draft and returns its case number. */
  @Post()
  create(@Body('applicantId') applicantId?: unknown) {
    return this.roadPermitService.create(applicantId);
  }

  @Get('applicants')
  @RequireRoles({ actors: ['ADMINISTRATOR'] })
  @Header('Cache-Control', 'no-store')
  listApplicants(): Promise<ApplicantChoice[]> {
    return this.roadPermitService.listApplicants();
  }

  /** Passes the untrusted body to the service's submission parser. */
  @Post(':id/submit')
  async submit(@Param('id') id: string, @Body() dto: unknown) {
    try {
      const application = await this.roadPermitService.submit(id, dto);
      this.logger.log(`Road permit submitted ${application.caseNumber}`);
      return application;
    } catch (error) {
      this.logger.error('Road permit submission failed');
      throw error;
    }
  }

  /**
   * Lists drafts for administrators and enables the applicant overview in development.
   * @param request - The request with the current principal resolved by the guard.
   * @returns The draft summaries in the caller's scope.
   */
  @Get('drafts')
  @Header('Cache-Control', 'no-store')
  findAll(@Req() request: Pick<AuthenticatedRequest, 'principal'>) {
    if (
      process.env.NODE_ENV !== 'development' &&
      request.principal?.actor !== 'ADMINISTRATOR'
    )
      throw new NotFoundException();
    return this.roadPermitService.findAll();
  }

  /**
   * Lists the Prisma usage types available for a permit category.
   * @param roadPermitType - The requested permit category
   * @returns The available road permit usage values
   */
  @Get('usage-types')
  getUsageTypes(
    @Query('roadPermitType') roadPermitType: RoadPermitType,
  ): Usage[] {
    if (
      roadPermitType !== 'roadPermit' &&
      roadPermitType !== 'roadPermitEvent'
    ) {
      throw new BadRequestException(
        'roadPermitType must be roadPermit or roadPermitEvent.',
      );
    }
    return usagesForPermit(roadPermitType);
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

  /** Loads a road-permit draft by its case number. */
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.roadPermitService.findOne(id);
  }

  /** Passes the untrusted snapshot to the service's draft parser. */
  @Patch(':id')
  update(@Param('id') id: string, @Body() updateRoadPermitDto: unknown) {
    return this.roadPermitService.update(id, updateRoadPermitDto);
  }

  /** Passes the numeric route ID to the service for removal. */
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.roadPermitService.remove(+id);
  }
}
