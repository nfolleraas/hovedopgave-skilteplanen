import { Module } from '@nestjs/common';
import { ActorsModule } from './modules/actors/actors.module.js';
import { AddressModule } from './modules/address/address.module.js';
import { AdministratorsModule } from './modules/administrators/administrators.module.js';
import { ApplicantsModule } from './modules/applicants/applicants.module.js';
import { ApplicationsModule } from './modules/applications/applications.module.js';
import { ApplicationsPersistenceModule } from './modules/applications/applications-persistence.module.js';
import { DraftCleanupService } from './modules/applications/draft-cleanup.service.js';
import { AreasModule } from './modules/areas/areas.module.js';
import { CaseWorkersModule } from './modules/case-workers/case-workers.module.js';
import { ContactPersonsModule } from './modules/contact-persons/contact-persons.module.js';
import { DocumentsModule } from './modules/documents/documents.module.js';
import { FeedbackModule } from './modules/feedback/feedback.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { MunicipalitiesModule } from './modules/municipalities/municipalities.module.js';
import { PrismaModule } from './modules/prisma/prisma.module.js';
import { R2Module } from './modules/r2/r2.module.js';
import { RoadPermitModule } from './modules/road-permit/road-permit.module.js';
import { SecurityModule } from './modules/security/security.module.js';
import { SignPlansModule } from './modules/sign-plans/sign-plans.module.js';

@Module({
  providers: [DraftCleanupService],
  imports: [
    ActorsModule,
    AddressModule,
    AdministratorsModule,
    HealthModule,
    PrismaModule,
    SecurityModule,
    AreasModule,
    CaseWorkersModule,
    MunicipalitiesModule,
    ApplicantsModule,
    ApplicationsPersistenceModule,
    ApplicationsModule,
    ContactPersonsModule,
    RoadPermitModule,
    R2Module,
    DocumentsModule,
    SignPlansModule,
    FeedbackModule,
  ],
})
export class AppModule {}
