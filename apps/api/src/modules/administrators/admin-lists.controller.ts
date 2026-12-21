import { Controller, Get, Header } from '@nestjs/common';
import { AdminListsRepository } from './admin-lists.repository.js';

// TODO: Verify administrator status before allowing any of these list requests.
@Controller('admin')
export class AdminListsController {
  /**
   * Connects the dashboard routes to their read queries.
   * @param lists - The dashboard list repository.
   * @returns Nothing.
   */
  constructor(private readonly lists: AdminListsRepository) {}

  /**
   * Retrieves the administrator view of municipalities.
   * @returns The dashboard rows ordered by name.
   */
  @Get('municipalities')
  @Header('Cache-Control', 'no-store')
  municipalities(): ReturnType<AdminListsRepository['municipalities']> {
    return this.lists.municipalities();
  }

  /**
   * Retrieves the administrator view of case workers.
   * @returns The dashboard rows ordered by name.
   */
  @Get('case-workers')
  @Header('Cache-Control', 'no-store')
  caseWorkers(): ReturnType<AdminListsRepository['caseWorkers']> {
    return this.lists.caseWorkers();
  }

  /**
   * Retrieves the administrator view of administrators.
   * @returns The dashboard rows ordered by name.
   */
  @Get('administrators')
  @Header('Cache-Control', 'no-store')
  administrators(): ReturnType<AdminListsRepository['administrators']> {
    return this.lists.administrators();
  }
}
