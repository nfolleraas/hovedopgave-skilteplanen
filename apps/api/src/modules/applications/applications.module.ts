import { Module } from '@nestjs/common';
import { RoadPermitModule } from '../road-permit/road-permit.module.js';
import { ApplicationAuthGuard } from './application-auth.guard.js';
import { ApplicationsController } from './applications.controller.js';
import { ApplicationsService } from './applications.service.js';
import { ApplicationsPersistenceModule } from './applications-persistence.module.js';

@Module({
  imports: [ApplicationsPersistenceModule, RoadPermitModule],
  controllers: [ApplicationsController],
  providers: [ApplicationsService, ApplicationAuthGuard],
})
export class ApplicationsModule {}
