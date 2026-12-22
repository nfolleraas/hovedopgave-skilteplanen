import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Actor, Prisma } from '../../generated/prisma/client.js';
import { ActorRole } from '../../generated/prisma/enums.js';
import { AddressService } from '../address/address.service.js';
import { ApplicationsRepository } from '../applications/applications.repository.js';
import { findInvalidContactPersonFields } from '../contact-persons/rules/contact-person-rules.js';
import { AuthorizationService } from '../security/authorization/authorization.service.js';
import { ActorsRepository } from './actors.repository.js';
import type { ActorDraftDto } from './dto/actor-draft.dto.js';
import { CreateActorDto } from './dto/create-actor.dto.js';
import { UpdateActorDto } from './dto/update-actor.dto.js';
import { ActorMapper } from './mappers/actor.mapper.js';

@Injectable()
export class ActorsService {
  /**
   * Creates the domain service with current-request authorization.
   * @param authorization - The authorization dependency for authorized resource operations.
   * @param applicationsRepository - The applicationsRepository dependency for authorized resource operations.
   * @param actorsRepository - The actorsRepository dependency for authorized resource operations.
   * @param actorMapper - The actorMapper dependency for authorized resource operations.
   * @param addressService - The addressService dependency for authorized resource operations.
   * @returns The domain service.
   */
  constructor(
    private readonly authorization: AuthorizationService,
    private readonly applicationsRepository: ApplicationsRepository,
    private readonly actorsRepository: ActorsRepository,
    private readonly actorMapper: ActorMapper,
    private readonly addressService: AddressService,
  ) {}

  /**
   * Creates an actor for an existing application, reusing a matching address
   * and applying role-specific business rules.
   * @param createActorDto - Actor details and application case number
   * @returns The created actor with its address and contact persons
   */
  async create(
    createActorDto: CreateActorDto,
  ): Promise<Awaited<ReturnType<ActorsRepository['create']>>> {
    await this.authorization.requireApplication(
      createActorDto.applicationCaseNumber,
    );
    if (
      createActorDto.role === ActorRole.Private &&
      createActorDto.contactPerson !== undefined
    ) {
      throw new BadRequestException(
        'Private actors cannot have a contact person.',
      );
    }
    const application = await this.applicationsRepository.get(
      createActorDto.applicationCaseNumber,
    );
    if (!application) {
      throw new NotFoundException('Application not found');
    }
    if (
      createActorDto.contactPerson &&
      findInvalidContactPersonFields(
        application.type,
        createActorDto.contactPerson,
      ).length
    ) {
      throw new BadRequestException('Contact-person details are invalid.');
    }

    return this.actorsRepository.withTransaction(async (repository) => {
      await this.rejectDuplicate(
        repository,
        {
          cvrNumber:
            createActorDto.role === ActorRole.Private
              ? null
              : (createActorDto.cvrNumber ?? null),
          email: createActorDto.email,
        },
        { caseNumber: createActorDto.applicationCaseNumber },
      );

      const address = await this.addressService.findMatching(
        createActorDto.address,
      );
      const { contactPerson, ...actorFields } = createActorDto;
      const actorData = {
        ...actorFields,
        ...(createActorDto.role === ActorRole.Private
          ? { cvrNumber: null, department: null }
          : {}),
        contactPersons: contactPerson ? [contactPerson] : undefined,
      };

      const data = this.actorMapper.toCreateInput(actorData, address?.uuid);
      return repository.create(data);
    });
  }

  /**
   * Creates validated actor drafts and their contacts inside the application's transaction.
   * @param transaction - The shared submission transaction client
   * @param applicationCaseNumber - The application being submitted
   * @param actors - The fully validated actor drafts
   * @returns A promise that resolves after every actor and contact has been created
   */
  async createForSubmission(
    transaction: Prisma.TransactionClient,
    applicationCaseNumber: string,
    actors: ActorDraftDto[],
  ): Promise<void> {
    for (const actor of actors) {
      if (actor.role === ActorRole.Private && actor.contactPersons?.length) {
        throw new BadRequestException(
          'Private actors cannot have a contact person.',
        );
      }
      const dto = { ...actor, applicationCaseNumber };
      const data = this.actorMapper.toCreateInput(
        actor.role === ActorRole.Private
          ? { ...dto, cvrNumber: null, department: null }
          : dto,
      );
      await this.actorsRepository.create(data, transaction);
    }
  }

  /**
   * Lists actors with their related details.
   * @param caseNumber - Optional application case number to filter by
   * @returns The matching actors with their related details
   */
  async findAll(caseNumber?: string): ReturnType<ActorsRepository['getAll']> {
    if (caseNumber) await this.authorization.requireApplication(caseNumber);
    return this.actorsRepository.getAll(
      caseNumber,
      this.authorization.applicationScope(),
    );
  }

  /**
   * Finds an actor or throws a not-found exception.
   * @param uuid - UUID of the actor to find
   * @returns The actor with its related details
   */
  async findOne(
    uuid: string,
  ): Promise<NonNullable<Awaited<ReturnType<ActorsRepository['get']>>>> {
    await this.authorization.requireActor(uuid);
    const actor = await this.actorsRepository.get(uuid);
    if (!actor) {
      throw new NotFoundException('Actor not found');
    }
    return actor;
  }

  /**
   * Updates supplied actor fields while rejecting role changes and reporting
   * missing actors as not found.
   * @param uuid - UUID of the actor to update
   * @param updateActorDto - Actor fields to update
   * @returns The updated actor with its related details
   */
  async update(
    uuid: string,
    updateActorDto: UpdateActorDto,
  ): Promise<NonNullable<Awaited<ReturnType<ActorsRepository['update']>>>> {
    await this.authorization.requireActor(uuid);
    if ('role' in updateActorDto) {
      throw new BadRequestException(
        'Actor role can only be set during creation',
      );
    }
    return this.actorsRepository.withTransaction(async (repository) => {
      let contactUpdate: Prisma.ActorUpdateInput = {};
      if (updateActorDto.contactPerson !== undefined) {
        const existing = await repository.get(uuid);
        if (!existing) throw new NotFoundException('Actor not found');
        const caseNumber = updateActorDto.applicationCaseNumber;
        if (
          !caseNumber ||
          !(await repository.belongsToApplication(uuid, caseNumber))
        ) {
          throw new BadRequestException(
            'A linked application is required to update actor contacts.',
          );
        }
        const contact = updateActorDto.contactPerson;
        if (contact && existing.role === ActorRole.Private) {
          throw new BadRequestException(
            'Private actors cannot have a contact person.',
          );
        }
        const application = await this.applicationsRepository.get(caseNumber);
        if (!application) throw new NotFoundException('Application not found');
        if (
          contact &&
          findInvalidContactPersonFields(application.type, contact).length
        ) {
          throw new BadRequestException('Contact-person details are invalid.');
        }
        const current = existing.contactPersons.filter(
          (item) => item.applicationId === caseNumber,
        );
        if (current.length > 1) {
          throw new BadRequestException(
            'The actor has multiple contacts; update them individually.',
          );
        }
        contactUpdate = {
          contactPersons: {
            ...(contact
              ? {
                  ...(current[0]
                    ? {
                        update: {
                          where: { uuid: current[0].uuid },
                          data: {
                            name: contact.name.trim(),
                            email: contact.email.trim(),
                            phoneNumber: contact.phoneNumber,
                            availability:
                              contact.availability ?? current[0].availability,
                          },
                        },
                      }
                    : {
                        create: this.actorMapper.toContactCreateInput(
                          contact,
                          caseNumber,
                        ),
                      }),
                }
              : { deleteMany: { applicationId: caseNumber } }),
          },
        };
      }
      if (
        updateActorDto.email !== undefined ||
        updateActorDto.cvrNumber !== undefined
      ) {
        const existing = await repository.get(uuid);
        if (!existing) throw new NotFoundException('Actor not found');
        await this.rejectDuplicate(
          repository,
          {
            cvrNumber: updateActorDto.cvrNumber ?? existing.cvrNumber,
            email: updateActorDto.email ?? existing.email,
          },
          { actors: { some: { uuid } } },
          uuid,
        );
      }
      const address = updateActorDto.address
        ? await this.addressService.findMatching(updateActorDto.address)
        : undefined;
      const actor = await repository.update(uuid, {
        ...this.actorMapper.toUpdateInput(updateActorDto, address?.uuid),
        ...contactUpdate,
      });
      if (!actor) {
        throw new NotFoundException('Actor not found');
      }
      return actor;
    });
  }

  /**
   * Rejects an actor identity already linked to the selected application.
   * @param repository - The actor lookup provider, which may be bound to a transaction
   * @param identity - The CVR number and email to check
   * @param application - The application scope for duplicate detection
   * @param excludeUuid - The existing actor to ignore when updating
   * @returns A promise that resolves if no matching actor exists
   */
  private async rejectDuplicate(
    repository: Pick<ActorsRepository, 'findDuplicate'>,
    identity: { cvrNumber: string | null; email: string },
    application: Prisma.ApplicationWhereInput,
    excludeUuid?: string,
  ): Promise<void> {
    const duplicate = await repository.findDuplicate(
      identity,
      application,
      excludeUuid,
    );
    if (duplicate) {
      const field = identity.cvrNumber?.trim() ? 'cvrNumber' : 'email';
      throw new ConflictException({
        field,
        message:
          field === 'cvrNumber'
            ? 'En aktør med dette CVR-nummer findes allerede på ansøgningen.'
            : 'En aktør med denne e-mailadresse findes allerede på ansøgningen.',
      });
    }
  }

  /**
   * Deletes an actor or throws a not-found exception.
   * @param uuid - UUID of the actor to delete
   * @returns The deleted actor
   */
  async delete(uuid: string): Promise<Actor> {
    await this.authorization.requireActor(uuid);
    const actor = await this.actorsRepository.delete(uuid);
    if (!actor) {
      throw new NotFoundException('Actor not found');
    }
    return actor;
  }
}
