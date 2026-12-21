import { ValidationPipe } from '@nestjs/common';
import { ActorRole } from '../../../generated/prisma/enums.js';
import { CreateActorDto } from './create-actor.dto.js';

describe('CreateActorDto', () => {
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  });
  const metadata = { type: 'body' as const, metatype: CreateActorDto };
  const validActor = {
    applicationCaseNumber: 'CASE-123',
    role: ActorRole.Contractor,
    name: 'Østergaard Entreprise',
    phoneNumber: '12345678',
    email: 'actor@example.com',
    cvrNumber: '87654321',
    department: 'Anlæg',
    address: {
      street: 'Testvej',
      houseNumber: '1',
      postalCode: '5000',
      city: 'Odense',
    },
  };

  it('allows omitted or blank departments', /**
   * Checks optional departments under the global validation settings.
   * @returns A promise that resolves after the assertions
   */ async () => {
    for (const department of [undefined, '', '   ']) {
      await expect(
        pipe.transform({ ...validActor, department }, metadata),
      ).resolves.toMatchObject({ role: ActorRole.Contractor });
    }
  });

  it('accepts the frontend payload and rejects incomplete nested contacts', async () => {
    await expect(pipe.transform(validActor, metadata)).resolves.toMatchObject(
      validActor,
    );
    await expect(
      pipe.transform({ ...validActor, contactPerson: {} }, metadata),
    ).rejects.toThrow();
  });

  it('accepts complete nested contact details on the actor request', /**
   * Checks that valid contact fields survive global whitelist validation.
   * @returns A promise that resolves after validating the nested contact
   */ async (): Promise<void> => {
    const input = {
      ...validActor,
      contactPerson: {
        name: 'Jane Doe',
        email: 'jane@example.com',
        phoneNumber: '87654321',
      },
    };
    await expect(pipe.transform(input, metadata)).resolves.toMatchObject(input);
    await expect(
      pipe.transform(
        {
          ...input,
          contactPerson: { ...input.contactPerson, actorId: 'untrusted' },
        },
        metadata,
      ),
    ).rejects.toThrow();
  });

  it.each([
    ['applicationCaseNumber', undefined],
    ['applicationCaseNumber', '   '],
    ['role', 'Unknown'],
    ['role', undefined],
    ['name', 123],
    ['name', null],
    ['name', '   '],
    ['phoneNumber', 12345678],
    ['phoneNumber', '123'],
    ['email', 'invalid'],
    ['cvrNumber', undefined],
    ['cvrNumber', 'abcdefgh'],
    ['department', 123],
    ['department', null],
    ['address', null],
    ['address', []],
  ])('rejects invalid %s: %j', async (field, value) => {
    await expect(
      pipe.transform({ ...validActor, [field]: value }, metadata),
    ).rejects.toThrow('Bad Request Exception');
  });

  it.each(['street', 'houseNumber', 'postalCode', 'city'])(
    'rejects a whitespace-only address %s',
    async (field) => {
      await expect(
        pipe.transform(
          {
            ...validActor,
            address: { ...validActor.address, [field]: '   ' },
          },
          metadata,
        ),
      ).rejects.toThrow('Bad Request Exception');
    },
  );

  it('supports private actors without business fields', async () => {
    const { cvrNumber, department, ...actor } = validActor;
    const dto = Object.assign(new CreateActorDto(), {
      ...actor,
      role: ActorRole.Private,
    });

    await expect(pipe.transform(dto, metadata)).resolves.toMatchObject(dto);
  });
});
