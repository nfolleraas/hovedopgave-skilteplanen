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
import { ContactPersonService } from './contact-person.service.js';
import { CreateContactPersonDto } from './dto/create-contact-person.dto.js';
import { UpdateContactPersonDto } from './dto/update-contact-person.dto.js';

@Controller('contact-person')
export class ContactPersonController {
  constructor(private readonly contactPersonService: ContactPersonService) {}

  @Post()
  @RequireRoles({ actors: ['APPLICANT', 'ADMINISTRATOR'] })
  create(@Body() createContactPersonDto: CreateContactPersonDto): string {
    return this.contactPersonService.create(createContactPersonDto);
  }

  @Get()
  @RequireRoles({ actors: ['APPLICANT', 'ADMINISTRATOR'] })
  findAll(): string {
    return this.contactPersonService.findAll();
  }

  @Get(':id')
  @RequireRoles({ actors: ['APPLICANT', 'ADMINISTRATOR'] })
  findOne(@Param('id') id: string): string {
    return this.contactPersonService.findOne(+id);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() updateContactPersonDto: UpdateContactPersonDto,
  ): string {
    return this.contactPersonService.update(+id, updateContactPersonDto);
  }

  @Delete(':id')
  @RequireRoles({ actors: ['APPLICANT', 'ADMINISTRATOR'] })
  remove(@Param('id') id: string): string {
    return this.contactPersonService.remove(+id);
  }
}
