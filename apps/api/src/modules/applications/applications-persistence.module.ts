import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { ApplicationsRepository } from './applications.repository.js';

@Module({
  imports: [PrismaModule],
  providers: [ApplicationsRepository],
  exports: [ApplicationsRepository],
})
export class ApplicationsPersistenceModule {}
