import { Controller, Get } from '@nestjs/common';
import { RequireRoles } from '../security/authorization/require-roles.decorator.js';
import { MunicipalityService } from './municipality.service.js';

@RequireRoles({ actors: ['APPLICANT', 'CASE_WORKER', 'ADMINISTRATOR'] })
@Controller('municipalities')
export class MunicipalityController {
  constructor(private readonly municipalities: MunicipalityService) {}

  /** Returns the municipality choices for the application form. */
  @Get()
  findAll() {
    return this.municipalities.findAll();
  }
}
