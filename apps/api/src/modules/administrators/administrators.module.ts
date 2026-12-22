import { Module } from '@nestjs/common';
import { AdminListsController } from './admin-lists.controller.js';
import { AdminListsRepository } from './admin-lists.repository.js';
import { AdminListsService } from './admin-lists.service.js';
import { AdministratorsController } from './administrators.controller.js';
import { AdministratorsRepository } from './administrators.repository.js';
import { AdministratorsService } from './administrators.service.js';

@Module({
  controllers: [AdministratorsController, AdminListsController],
  providers: [
    AdministratorsRepository,
    AdministratorsService,
    AdminListsRepository,
    AdminListsService,
  ],
})
export class AdministratorsModule {}
