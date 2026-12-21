import { Module } from '@nestjs/common';
import { AddressModule } from '../address/address.module.js';
import { ApplicationsPersistenceModule } from '../applications/applications-persistence.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { ActorsController } from './actors.controller.js';
import { ActorsRepository } from './actors.repository.js';
import { ActorsService } from './actors.service.js';
import { ActorMapper } from './mappers/actor.mapper.js';

@Module({
  imports: [PrismaModule, ApplicationsPersistenceModule, AddressModule],
  controllers: [ActorsController],
  providers: [ActorsService, ActorsRepository, ActorMapper],
  exports: [ActorsService],
})
export class ActorsModule {}
