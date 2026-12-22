import { Module } from '@nestjs/common';
import { AddressModule } from '../address/address.module.js';
import { SessionModule } from '../security/session.module.js';
import { ApplicantsController } from './applicants.controller.js';
import { ApplicantsRepository } from './applicants.repository.js';
import { ApplicantsService } from './applicants.service.js';

@Module({
  imports: [AddressModule, SessionModule],
  controllers: [ApplicantsController],
  providers: [ApplicantsRepository, ApplicantsService],
})
export class ApplicantsModule {}
