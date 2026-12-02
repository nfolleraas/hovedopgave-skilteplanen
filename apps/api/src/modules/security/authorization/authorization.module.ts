import { Global, Module } from '@nestjs/common';
import { AuthorizationRepository } from './authorization.repository.js';

@Global()
@Module({
  providers: [AuthorizationRepository],
  exports: [AuthorizationRepository],
})
export class AuthorizationModule {}
