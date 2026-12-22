import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { RequireRoles } from '../security/authorization/require-roles.decorator.js';
import { AllowAnyAuthenticated } from '../security/decorators/allow-any-authenticated.decorator.js';
import { ApplicationsService } from './applications.service.js';
import { CreateApplicationDto } from './dto/create-application.dto.js';
import { UpdateApplicationDto } from './dto/update-application.dto.js';

@Controller('applications')
export class ApplicationsController {
  constructor(private readonly applicationsService: ApplicationsService) {}

  @Post()
  @RequireRoles({ actors: ['APPLICANT', 'ADMINISTRATOR'] })
  create(@Body() createApplicationDto: CreateApplicationDto): string {
    return this.applicationsService.create(createApplicationDto);
  }

  @Get()
  @RequireRoles({ actors: ['ADMINISTRATOR'] })
  findAll(): string {
    return this.applicationsService.findAll();
  }

  @Get(':id')
  @AllowAnyAuthenticated()
  findOne(@Param('id') id: string): string {
    return this.applicationsService.findOne(+id);
  }

  @Patch(':id')
  @RequireRoles({ actors: ['APPLICANT', 'ADMINISTRATOR'] })
  update(
    @Param('id') id: string,
    @Body() updateApplicationDto: UpdateApplicationDto,
  ): string {
    return this.applicationsService.update(+id, updateApplicationDto);
  }

  @Delete(':id')
  @RequireRoles({ actors: ['APPLICANT', 'ADMINISTRATOR'] })
  remove(@Param('id') id: string): string {
    return this.applicationsService.remove(+id);
  }
}
