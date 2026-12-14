import { Module } from '@nestjs/common';
import { CaseWorkersModule } from '../case-workers/case-workers.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { MunicipalitiesController } from './municipalities.controller.js';
import { MunicipalitiesRepository } from './municipalities.repository.js';
import { MunicipalitiesService } from './municipalities.service.js';

@Module({
  imports: [PrismaModule, CaseWorkersModule],
  controllers: [MunicipalitiesController],
  providers: [MunicipalitiesService, MunicipalitiesRepository],
  exports: [MunicipalitiesService],
})
export class MunicipalitiesModule {}
