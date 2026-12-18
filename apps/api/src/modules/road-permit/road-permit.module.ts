import { Module } from '@nestjs/common';
import { MunicipalitiesModule } from '../municipalities/municipalities.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { RoadPermitController } from './road-permit.controller.js';
import { RoadPermitRepository } from './road-permit.repository.js';
import { RoadPermitService } from './road-permit.service.js';

@Module({
  imports: [PrismaModule, MunicipalitiesModule],
  controllers: [RoadPermitController],
  providers: [RoadPermitRepository, RoadPermitService],
  exports: [RoadPermitService],
})
export class RoadPermitModule {}
