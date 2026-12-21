import { Module } from '@nestjs/common';
import { ActorsModule } from '../actors/actors.module.js';
import { AreasModule } from '../areas/areas.module.js';
import { DocumentsModule } from '../documents/documents.module.js';
import { MunicipalitiesModule } from '../municipalities/municipalities.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { RoadPermitController } from './road-permit.controller.js';
import { RoadPermitRepository } from './road-permit.repository.js';
import { RoadPermitService } from './road-permit.service.js';

@Module({
  imports: [
    AreasModule,
    PrismaModule,
    MunicipalitiesModule,
    ActorsModule,
    DocumentsModule,
  ],
  controllers: [RoadPermitController],
  providers: [RoadPermitRepository, RoadPermitService],
  exports: [RoadPermitService],
})
export class RoadPermitModule {}
