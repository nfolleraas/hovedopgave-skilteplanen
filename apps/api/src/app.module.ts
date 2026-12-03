import { Module } from '@nestjs/common';
import { ActorsModule } from './modules/actors/actors.module.js';
import { AddressModule } from './modules/address/address.module.js';
import { ApplicantsModule } from './modules/applicants/applicants.module.js';
import { ApplicationsModule } from './modules/applications/applications.module.js';
import { AreasModule } from './modules/areas/areas.module.js';
import { ContactPersonModule } from './modules/contact-person/contact-person.module.js';
import { DocumentsModule } from './modules/documents/documents.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { MunicipalityModule } from './modules/municipality/municipality.module.js';
import { PrismaModule } from './modules/prisma/prisma.module.js';
import { R2Module } from './modules/r2/r2.module.js';
import { RoadPermitModule } from './modules/road-permit/road-permit.module.js';
import { SecurityModule } from './modules/security/security.module.js';
import { SignPlansModule } from './modules/sign-plans/sign-plans.module.js';

@Module({
  imports: [
    ActorsModule,
    AddressModule,
    ContactPersonModule,
    HealthModule,
    PrismaModule,
    SecurityModule,
    ApplicationsModule,
    AreasModule,
    MunicipalityModule,
    ActorsModule,
    ApplicantsModule,
    RoadPermitModule,
    R2Module,
    DocumentsModule,
    SignPlansModule,
  ],
})
export class AppModule {}
