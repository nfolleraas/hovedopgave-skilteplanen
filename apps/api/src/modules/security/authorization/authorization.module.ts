import { Global, Module } from '@nestjs/common';
import { AuthorizationRepository } from './authorization.repository.js';
import { AuthorizationService } from './authorization.service.js';

@Global()
@Module({
  providers: [AuthorizationRepository, AuthorizationService],
  exports: [AuthorizationRepository, AuthorizationService],
})
export class AuthorizationModule {}
