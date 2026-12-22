import { Body, Controller, Get, Header, Patch, Post } from '@nestjs/common';
import { UpdateContactDto } from '../../common/update-contact.dto.js';
import { AuthorizationService } from '../security/authorization/authorization.service.js';
import { RequireRoles } from '../security/authorization/require-roles.decorator.js';
import type { AdministratorProfile } from './administrators.repository.js';
import { AdministratorsService } from './administrators.service.js';
import { CreateAdministratorDto } from './dto/create-administrator.dto.js';

@Controller('administrators')
@RequireRoles({ actors: ['ADMINISTRATOR'] })
export class AdministratorsController {
  constructor(
    private readonly service: AdministratorsService,
    private readonly authorization: AuthorizationService,
  ) {}

  @Post()
  create(@Body() dto: CreateAdministratorDto): Promise<{ uuid: string }> {
    return this.service.create(this.authorization.principal().subject, dto);
  }

  @Get('me')
  @Header('Cache-Control', 'no-store')
  getProfile(): Promise<AdministratorProfile> {
    return this.service.getProfile(this.authorization.principal().subject);
  }

  @Patch('me')
  @Header('Cache-Control', 'no-store')
  updateProfile(@Body() data: UpdateContactDto): Promise<AdministratorProfile> {
    return this.service.updateProfile(
      this.authorization.principal().subject,
      data,
    );
  }

  /**
   * Retrieves the administrator view of municipalities.
   * @returns The dashboard rows ordered by name.
   */
  @Get('municipalities')
  @Header('Cache-Control', 'no-store')
  municipalities(): ReturnType<AdministratorsService['municipalities']> {
    return this.service.municipalities();
  }

  /**
   * Retrieves the administrator view of case workers.
   * @returns The dashboard rows ordered by name.
   */
  @Get('case-workers')
  @Header('Cache-Control', 'no-store')
  caseWorkers(): ReturnType<AdministratorsService['caseWorkers']> {
    return this.service.caseWorkers();
  }

  /**
   * Retrieves the administrator view of administrators.
   * @returns The dashboard rows ordered by name.
   */
  @Get()
  @Header('Cache-Control', 'no-store')
  administrators(): ReturnType<AdministratorsService['administrators']> {
    return this.service.administrators();
  }
}
