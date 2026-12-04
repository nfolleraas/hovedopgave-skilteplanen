import { Controller, Get } from '@nestjs/common';
import { Public } from '../security/decorators/public.decorator.js';
import { MunicipalityService } from './municipality.service.js';

@Controller(['municipality', 'municipalities'])
export class MunicipalityController {
  constructor(private readonly municipalities: MunicipalityService) {}

  /**
   * Returns public municipality choices for login and application forms.
   * @returns The municipality IDs and names ordered by name.
   */
  @Public()
  @Get()
  findAll(): Promise<{ id: number; name: string }[]> {
    return this.municipalities.findAll();
  }
}
