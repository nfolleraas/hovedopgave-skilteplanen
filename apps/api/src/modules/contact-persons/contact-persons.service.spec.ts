import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { createAuthorizationMock } from '../../../test/fixtures/authorization.js';
import { Prisma } from '../../generated/prisma/client.js';
import {
  ActorRole,
  ApplicationType,
  Availability,
  Status,
} from '../../generated/prisma/enums.js';
import { AuthorizationService } from '../security/authorization/authorization.service.js';
import { ContactPersonsRepository } from './contact-persons.repository.js';
import { ContactPersonsService } from './contact-persons.service.js';

/**
 * Creates an application fixture for contact-person rules.
 * @param overrides - Optional application type and status overrides.
 * @returns The application fixture.
 */
function buildApplication(
  overrides: Partial<{ type: ApplicationType; status: Status }> = {},
) {
  return {
    caseNumber: 'APP-1',
    type: ApplicationType.ExcavationPermit,
    status: Status.Draft,
    ...overrides,
  };
}

/**
 * Creates a contact-person fixture linked to an application.
 * @param overrides - Optional contact-person field overrides.
 * @returns The contact-person fixture.
 */
function buildContactPerson(overrides: Record<string, unknown> = {}) {
  return {
    uuid: 'contact-1',
    name: 'Jens Jensen',
    availability: Availability.Day,
    phoneNumber: '12345678',
    email: 'jens@example.com',
    applicationId: 'APP-1',
    actorId: 'actor-1',
    application: buildApplication(),
    ...overrides,
  };
}

const actor = { uuid: 'actor-1' };

const createDto = {
  applicationId: 'APP-1',
  actorId: 'actor-1',
  name: 'Jens Jensen',
  availability: Availability.Evening,
  phoneNumber: '12345678',
  email: 'jens@example.com',
};

/**
 * Creates Prisma's missing-record error for repository doubles.
 * @returns The missing-record error.
 */
function recordNotFound(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('No record found.', {
    code: 'P2025',
    clientVersion: 'test',
  });
}

describe('ContactPersonsService', () => {
  let service: ContactPersonsService;
  let authorization: ReturnType<typeof createAuthorizationMock>;
  let repository: {
    add: ReturnType<typeof vi.fn>;
    getAllByApplication: ReturnType<typeof vi.fn>;
    getById: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
    countByApplication: ReturnType<typeof vi.fn>;
    findDuplicate: ReturnType<typeof vi.fn>;
    getApplication: ReturnType<typeof vi.fn>;
    getActorOnApplication: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    authorization = createAuthorizationMock();
    repository = {
      add: vi.fn(),
      getAllByApplication: vi.fn(),
      getById: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      countByApplication: vi.fn(),
      findDuplicate: vi.fn().mockResolvedValue(null),
      getApplication: vi.fn(),
      getActorOnApplication: vi.fn().mockResolvedValue(actor),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ContactPersonsService,
        { provide: AuthorizationService, useValue: authorization },
        { provide: ContactPersonsRepository, useValue: repository },
      ],
    }).compile();

    service = module.get(ContactPersonsService);
  });

  it('rejects listing and creating contacts outside the application scope', async () => {
    repository.getApplication.mockResolvedValue(buildApplication());
    authorization.requireApplication.mockRejectedValue(new NotFoundException());

    await expect(service.findByApplication('APP-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(service.create(createDto)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(repository.getAllByApplication).not.toHaveBeenCalled();
    expect(repository.add).not.toHaveBeenCalled();
  });

  it('rejects contact reads, updates and deletion outside the application scope', async () => {
    repository.getById.mockResolvedValue(buildContactPerson());
    authorization.requireApplication.mockRejectedValue(new NotFoundException());

    await expect(service.findOne('contact-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(service.update('contact-1', {})).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(service.remove('contact-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(authorization.requireApplication).toHaveBeenCalledWith('APP-1');
    expect(repository.update).not.toHaveBeenCalled();
    expect(repository.delete).not.toHaveBeenCalled();
  });

  it('rejects adding a contact to an actor shared outside the resource scope', async () => {
    repository.getApplication.mockResolvedValue(buildApplication());
    authorization.requireActor.mockRejectedValue(new NotFoundException());

    await expect(service.create(createDto)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(authorization.requireActor).toHaveBeenCalledWith('actor-1');
    expect(repository.add).not.toHaveBeenCalled();
  });

  describe('findByApplication', () => {
    it('returns the application with its contact persons', async () => {
      repository.getApplication.mockResolvedValue(buildApplication());
      repository.getAllByApplication.mockResolvedValue([buildContactPerson()]);

      const result = await service.findByApplication('APP-1');

      expect(result.application.caseNumber).toBe('APP-1');
      expect(result.contactPersons).toHaveLength(1);
      expect(result.contactPersons[0]).toEqual({
        uuid: 'contact-1',
        applicationId: 'APP-1',
        actorId: 'actor-1',
        name: 'Jens Jensen',
        availability: Availability.Day,
        phoneNumber: '12345678',
        email: 'jens@example.com',
      });
    });

    it('rejects a missing application', async () => {
      repository.getApplication.mockRejectedValue(recordNotFound());

      await expect(service.findByApplication('MISSING')).rejects.toMatchObject({
        response: { code: 'APPLICATION_NOT_FOUND' },
      });
    });
  });

  it('rejects contact creation for a private actor', /**
   * Checks that the legacy contact endpoint cannot bypass the actor role rule.
   * @returns A promise that resolves after verifying rejection without a write
   */ async (): Promise<void> => {
    repository.getApplication.mockResolvedValue(buildApplication());
    repository.getActorOnApplication.mockResolvedValue({
      ...actor,
      role: ActorRole.Private,
    });
    await expect(service.create(createDto)).rejects.toThrow(
      'Private actors cannot have a contact person.',
    );
    expect(repository.add).not.toHaveBeenCalled();
  });

  it('findOne rejects a missing contact person', async () => {
    repository.getById.mockRejectedValue(recordNotFound());

    await expect(service.findOne('missing')).rejects.toMatchObject({
      response: { code: 'CONTACT_PERSON_NOT_FOUND' },
    });
  });

  describe('create (UC-031)', () => {
    it('stores a complete contact person', async () => {
      repository.getApplication.mockResolvedValue(buildApplication());
      repository.add.mockResolvedValue(
        buildContactPerson({ availability: Availability.Evening }),
      );

      const result = await service.create(createDto);

      expect(repository.getActorOnApplication).toHaveBeenCalledWith(
        'actor-1',
        'APP-1',
      );
      expect(repository.add).toHaveBeenCalledWith({
        application: { connect: { caseNumber: 'APP-1' } },
        actor: { connect: { uuid: 'actor-1' } },
        name: 'Jens Jensen',
        availability: Availability.Evening,
        phoneNumber: '12345678',
        email: 'jens@example.com',
      });
      expect(result.availability).toBe(Availability.Evening);
    });

    it('removes spaces around the name and email before saving', async () => {
      repository.getApplication.mockResolvedValue(buildApplication());
      repository.add.mockResolvedValue(buildContactPerson());

      await service.create({
        ...createDto,
        name: '  Jens Jensen ',
        email: ' jens@example.com  ',
      });

      expect(repository.add).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Jens Jensen',
          email: 'jens@example.com',
        }),
      );
    });

    it('rejects a name of only spaces (UC-031 F1)', async () => {
      repository.getApplication.mockResolvedValue(buildApplication());

      await expect(
        service.create({ ...createDto, name: '   ' }),
      ).rejects.toMatchObject({
        response: { code: 'CONTACT_PERSON_INVALID', invalidFields: ['name'] },
      });
      expect(repository.add).not.toHaveBeenCalled();
    });

    it('sets availability to Day for road use applications (UC-031 A1)', async () => {
      repository.getApplication.mockResolvedValue(
        buildApplication({ type: ApplicationType.RoadUsePermit }),
      );
      repository.add.mockResolvedValue(buildContactPerson());

      await service.create({ ...createDto, availability: undefined });

      expect(repository.add).toHaveBeenCalledWith(
        expect.objectContaining({ availability: Availability.Day }),
      );
    });

    it('rejects a chosen availability for road use applications', async () => {
      repository.getApplication.mockResolvedValue(
        buildApplication({ type: ApplicationType.RoadUsePermit }),
      );

      await expect(service.create(createDto)).rejects.toMatchObject({
        response: {
          code: 'CONTACT_PERSON_FIELDS_NOT_ALLOWED',
          invalidFields: ['availability'],
        },
      });
      expect(repository.add).not.toHaveBeenCalled();
    });

    it('rejects invalid fields and lists them (UC-031 F1 to F4)', async () => {
      repository.getApplication.mockResolvedValue(buildApplication());

      await expect(
        service.create({
          ...createDto,
          name: ' ',
          phoneNumber: '123',
          email: 'not-an-email',
        }),
      ).rejects.toMatchObject({
        response: {
          code: 'CONTACT_PERSON_INVALID',
          invalidFields: ['name', 'phoneNumber', 'email'],
        },
      });
      expect(repository.add).not.toHaveBeenCalled();
    });

    it('rejects an actor that is not on the application', async () => {
      repository.getApplication.mockResolvedValue(buildApplication());
      repository.getActorOnApplication.mockResolvedValue(null);

      await expect(service.create(createDto)).rejects.toMatchObject({
        response: { code: 'ACTOR_NOT_FOUND' },
      });
      expect(repository.add).not.toHaveBeenCalled();
    });

    it('rejects new contact persons when the application is not editable', async () => {
      repository.getApplication.mockResolvedValue(
        buildApplication({ status: Status.Approved }),
      );

      await expect(service.create(createDto)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(repository.add).not.toHaveBeenCalled();
    });
  });

  describe('duplicates', () => {
    it('rejects a contact person that reuses a phone number or email', async () => {
      repository.getApplication.mockResolvedValue(buildApplication());
      repository.findDuplicate.mockResolvedValue(buildContactPerson());

      await expect(
        service.create({ ...createDto, name: ' Jens Jensen ' }),
      ).rejects.toMatchObject({
        response: { code: 'CONTACT_PERSON_DUPLICATE' },
      });
      expect(repository.findDuplicate).toHaveBeenCalledWith(
        {
          applicationId: 'APP-1',
          phoneNumber: '12345678',
          email: 'jens@example.com',
        },
        undefined,
      );
      expect(repository.add).not.toHaveBeenCalled();
    });

    it('rejects an update that reuses the email of another contact person', async () => {
      repository.getById.mockResolvedValue(buildContactPerson());
      repository.findDuplicate.mockResolvedValue(
        buildContactPerson({ uuid: 'contact-2', email: 'ny@example.com' }),
      );

      await expect(
        service.update('contact-1', { email: 'ny@example.com' }),
      ).rejects.toMatchObject({
        response: { code: 'CONTACT_PERSON_DUPLICATE' },
      });
      expect(repository.findDuplicate).toHaveBeenCalledWith(
        expect.objectContaining({ email: 'ny@example.com' }),
        'contact-1',
      );
      expect(repository.update).not.toHaveBeenCalled();
    });
  });

  describe('update (UC-033)', () => {
    it('saves the updated details', async () => {
      repository.getById.mockResolvedValue(buildContactPerson());
      repository.update.mockResolvedValue(
        buildContactPerson({ name: 'Ny Kontakt' }),
      );

      const result = await service.update('contact-1', { name: 'Ny Kontakt' });

      expect(repository.update).toHaveBeenCalledWith('contact-1', {
        name: 'Ny Kontakt',
        availability: Availability.Day,
        phoneNumber: undefined,
        email: undefined,
      });
      expect(result.name).toBe('Ny Kontakt');
    });

    it('removes spaces around an updated name', async () => {
      repository.getById.mockResolvedValue(buildContactPerson());
      repository.update.mockResolvedValue(buildContactPerson());

      await service.update('contact-1', { name: ' Ny Kontakt ' });

      expect(repository.update).toHaveBeenCalledWith(
        'contact-1',
        expect.objectContaining({ name: 'Ny Kontakt' }),
      );
    });

    it('keeps saved fields that are not part of the update', async () => {
      repository.getById.mockResolvedValue(
        buildContactPerson({ availability: Availability.Night }),
      );
      repository.update.mockResolvedValue(buildContactPerson());

      await service.update('contact-1', { phoneNumber: '87654321' });

      expect(repository.update).toHaveBeenCalledWith(
        'contact-1',
        expect.objectContaining({ availability: Availability.Night }),
      );
    });

    it('rejects an availability change for road use applications (UC-033 A1)', async () => {
      repository.getById.mockResolvedValue(
        buildContactPerson({
          application: buildApplication({
            type: ApplicationType.RoadUsePermit,
          }),
        }),
      );

      await expect(
        service.update('contact-1', { availability: Availability.Night }),
      ).rejects.toMatchObject({
        response: { code: 'CONTACT_PERSON_FIELDS_NOT_ALLOWED' },
      });
      expect(repository.update).not.toHaveBeenCalled();
    });

    it('rejects invalid updated fields (UC-033 F1, F3, F4)', async () => {
      repository.getById.mockResolvedValue(buildContactPerson());

      await expect(
        service.update('contact-1', { email: 'invalid' }),
      ).rejects.toMatchObject({
        response: { code: 'CONTACT_PERSON_INVALID', invalidFields: ['email'] },
      });
      expect(repository.update).not.toHaveBeenCalled();
    });

    it('rejects changes when the application is not editable', async () => {
      repository.getById.mockResolvedValue(
        buildContactPerson({
          application: buildApplication({ status: Status.InProgress }),
        }),
      );

      await expect(
        service.update('contact-1', { name: 'Ny Kontakt' }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(repository.update).not.toHaveBeenCalled();
    });
  });

  describe('remove (UC-032)', () => {
    it('deletes the contact person', async () => {
      repository.getById.mockResolvedValue(buildContactPerson());
      repository.countByApplication.mockResolvedValue(2);
      repository.delete.mockResolvedValue(buildContactPerson());

      await service.remove('contact-1');

      expect(repository.delete).toHaveBeenCalledWith('contact-1');
    });

    it('does not delete the last contact person (UC-032 F1)', async () => {
      repository.getById.mockResolvedValue(buildContactPerson());
      repository.countByApplication.mockResolvedValue(1);

      await expect(service.remove('contact-1')).rejects.toMatchObject({
        response: { code: 'LAST_CONTACT_PERSON' },
      });
      expect(repository.delete).not.toHaveBeenCalled();
    });

    it('rejects a missing contact person', async () => {
      repository.getById.mockRejectedValue(recordNotFound());

      await expect(service.remove('missing')).rejects.toMatchObject({
        response: { code: 'CONTACT_PERSON_NOT_FOUND' },
      });
    });

    it('does not delete when the application is not editable', async () => {
      repository.getById.mockResolvedValue(
        buildContactPerson({
          application: buildApplication({ status: Status.Rejected }),
        }),
      );

      await expect(service.remove('contact-1')).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(repository.delete).not.toHaveBeenCalled();
    });
  });
});
