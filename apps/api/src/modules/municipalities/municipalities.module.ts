import { Module } from '@nestjs/common';
import { CaseWorkersModule } from '../case-workers/case-workers.module.js';
import { MunicipalitiesController } from './municipalities.controller.js';
import { MunicipalitiesRepository } from './municipalities.repository.js';
import { MunicipalitiesService } from './municipalities.service.js';

@Module({
  imports: [CaseWorkersModule],
  controllers: [MunicipalitiesController],
  providers: [MunicipalitiesService, MunicipalitiesRepository],
})
export class MunicipalitiesModule {}
