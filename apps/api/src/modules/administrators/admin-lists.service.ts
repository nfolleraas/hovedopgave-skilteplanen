import { Injectable } from '@nestjs/common';
import { AdminListsRepository } from './admin-lists.repository.js';

@Injectable()
export class AdminListsService {
  constructor(private readonly lists: AdminListsRepository) {}

  /**
   * Retrieves the administrator view of municipalities.
   * @returns The dashboard rows ordered by name.
   */
  municipalities(): ReturnType<AdminListsRepository['municipalities']> {
    return this.lists.municipalities();
  }

  /**
   * Retrieves the administrator view of case workers.
   * @returns The dashboard rows ordered by name.
   */
  caseWorkers(): ReturnType<AdminListsRepository['caseWorkers']> {
    return this.lists.caseWorkers();
  }

  /**
   * Retrieves the administrator view of administrators.
   * @returns The dashboard rows ordered by name.
   */
  administrators(): ReturnType<AdminListsRepository['administrators']> {
    return this.lists.administrators();
  }
}
