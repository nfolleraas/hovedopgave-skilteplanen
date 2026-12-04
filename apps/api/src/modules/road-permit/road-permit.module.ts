import { Module } from '@nestjs/common';
import { ActorsModule } from '../actors/actors.module.js';
import { AreasModule } from '../areas/areas.module.js';
import { DocumentsModule } from '../documents/documents.module.js';
import { MunicipalityModule } from '../municipality/municipality.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { RoadPermitController } from './road-permit.controller.js';
import { RoadPermitRepository } from './road-permit.repository.js';
import { RoadPermitService } from './road-permit.service.js';

@Module({
  imports: [
    AreasModule,
    PrismaModule,
    MunicipalityModule,
    ActorsModule,
    DocumentsModule,
  ],
  controllers: [RoadPermitController],
  providers: [RoadPermitRepository, RoadPermitService],
})
export class RoadPermitModule {}
