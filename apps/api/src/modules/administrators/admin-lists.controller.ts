import { Controller, Get, Header } from '@nestjs/common';
import { AdminListsService } from './admin-lists.service.js';

// TODO: Verify administrator status before allowing any of these list requests.
@Controller('admin')
export class AdminListsController {
  constructor(private readonly lists: AdminListsService) {}

  /**
   * Retrieves the administrator view of municipalities.
   * @returns The dashboard rows ordered by name.
   */
  @Get('municipalities')
  @Header('Cache-Control', 'no-store')
  municipalities(): ReturnType<AdminListsService['municipalities']> {
    return this.lists.municipalities();
  }

  /**
   * Retrieves the administrator view of case workers.
   * @returns The dashboard rows ordered by name.
   */
  @Get('case-workers')
  @Header('Cache-Control', 'no-store')
  caseWorkers(): ReturnType<AdminListsService['caseWorkers']> {
    return this.lists.caseWorkers();
  }

  /**
   * Retrieves the administrator view of administrators.
   * @returns The dashboard rows ordered by name.
   */
  @Get('administrators')
  @Header('Cache-Control', 'no-store')
  administrators(): ReturnType<AdminListsService['administrators']> {
    return this.lists.administrators();
  }
}
