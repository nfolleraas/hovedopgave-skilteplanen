import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiExtraModels,
  getSchemaPath,
} from '@nestjs/swagger';
import { SignPlan } from '../../generated/prisma/client.js';
import { RequireRoles } from '../security/authorization/require-roles.decorator.js';
import { CreateSignPlanDto } from './dto/create-sign-plan.dto.js';
import { SignPlansService } from './sign-plans.service.js';

@ApiExtraModels(CreateSignPlanDto)
@RequireRoles({ actors: ['APPLICANT', 'CASE_WORKER', 'ADMINISTRATOR'] })
@Controller('sign-plans')
export class SignPlansController {
  /**
   * Connects sign-plan operations to the HTTP routes.
   * @param signPlansService - The sign-plan workflow service
   * @returns The sign-plan controller
   */
  constructor(private readonly signPlansService: SignPlansService) {}

  /**
   * Accepts an uploaded sign plan and creates its records.
   * @param file - The uploaded sign plan file
   * @param createSignPlanDto - The sign plan metadata supplied by the client
   * @returns The newly created sign plan
   */
  @Post()
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      allOf: [
        { $ref: getSchemaPath(CreateSignPlanDto) },
        {
          type: 'object',
          required: ['file'],
          properties: {
            file: {
              type: 'string',
              format: 'binary',
            },
          },
        },
      ],
    },
  })
  @UseInterceptors(FileInterceptor('file'))
  async create(
    @UploadedFile() file: Express.Multer.File,
    @Body() createSignPlanDto: CreateSignPlanDto,
  ): Promise<SignPlan> {
    // TODO(auth): Require login and permission to add sign plans to createSignPlanDto.applicationId.
    return await this.signPlansService.create(createSignPlanDto, file);
  }

  /**
   * Retrieves a sign plan by its document identifier.
   * @param uuid - The related document identifier
   * @returns The matching sign plan
   */
  @Get(':uuid')
  async findOne(@Param('uuid') uuid: string): Promise<SignPlan> {
    // TODO(auth): Require login and permission to view the application owning this document UUID.
    return await this.signPlansService.findOne(uuid);
  }
}
