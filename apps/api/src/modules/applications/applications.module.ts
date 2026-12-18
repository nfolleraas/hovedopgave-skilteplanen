import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { RoadPermitModule } from '../road-permit/road-permit.module.js';
import { ApplicationAuthGuard } from './application-auth.guard.js';
import { ApplicationsController } from './applications.controller.js';
import { ApplicationsRepository } from './applications.repository.js';
import { ApplicationsService } from './applications.service.js';

@Module({
  imports: [PrismaModule, RoadPermitModule],
  controllers: [ApplicationsController],
  providers: [
    ApplicationsService,
    ApplicationsRepository,
    ApplicationAuthGuard,
  ],
  exports: [ApplicationsRepository],
})
export class ApplicationsModule {}
