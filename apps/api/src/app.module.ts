import { Module } from '@nestjs/common';
import { DocumentsModule } from './modules/documents/documents.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { MunicipalityModule } from './modules/municipality/municipality.module.js';
import { PrismaModule } from './modules/prisma/prisma.module.js';
import { R2Module } from './modules/r2/r2.module.js';
import { RoadPermitModule } from './modules/road-permit/road-permit.module.js';
import { SignPlansModule } from './modules/sign-plans/sign-plans.module.js';

@Module({
  imports: [
    HealthModule,
    PrismaModule,
    MunicipalityModule,
    RoadPermitModule,
    R2Module,
    DocumentsModule,
    SignPlansModule,
  ],
})
export class AppModule {}
