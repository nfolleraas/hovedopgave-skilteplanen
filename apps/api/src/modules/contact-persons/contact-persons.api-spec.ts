import { randomUUID } from 'node:crypto';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { createAuthenticatedApplicant } from '../../../test/fixtures/authenticated-applicant.js';
import { AppModule } from '../../app.module.js';
import {
  ActorRole,
  ApplicationType,
  Status,
  TrafficChange,
} from '../../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';

// This suite writes to PostgreSQL. Use a database with migrations applied.
const databaseUrl = process.env.TEST_DATABASE_URL;

/**
 * Runs the contact persons endpoints against the database in
 * TEST_DATABASE_URL, and is skipped without it. Every test application gets a
 * unique case number, and afterAll removes the records the tests created.
 */
describe.skipIf(!databaseUrl)('/api/contact-persons (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let authenticated: Awaited<ReturnType<typeof createAuthenticatedApplicant>>;
  const run = randomUUID().slice(0, 8);
  const created = {
    caseNumbers: [] as string[],
    applicantIds: [] as string[],
    addressIds: [] as string[],
    actorIds: [] as string[],
  };

  /**
   * Creates an address that is removed after the suite.
   * @returns The UUID of the created address
   */
  async function createAddress(): Promise<string> {
    const { uuid } = await prisma.address.create({
      data: {
        street: 'Cikorievej',
        houseNumber: '1',
        postalCode: '5220',
        city: 'Odense SØ',
      },
    });
    created.addressIds.push(uuid);
    return uuid;
  }

  /**
   * Creates an actor on the application that is removed after the suite.
   * @param caseNumber - Case number of the application the actor joins
   * @param name - Name of the actor
   * @returns The created actor
   */
  async function createActor(caseNumber: string, name: string) {
    const actor = await prisma.actor.create({
      data: {
        name,
        role: ActorRole.Contractor,
        phoneNumber: '11111111',
        email: `${name.replaceAll(' ', '.').toLowerCase()}@example.com`,
        address: { connect: { uuid: await createAddress() } },
        applications: { connect: { caseNumber } },
      },
    });
    created.actorIds.push(actor.uuid);
    return actor;
  }

  /**
   * Creates a draft application with one actor, unless other values are given.
   * @param suffix - Text that makes the application's name unique
   * @param options - Optional application type, status and applicant owner
   * @returns The case number and the application's actor
   */
  async function createApplication(
    suffix: string,
    {
      type = ApplicationType.ExcavationPermit,
      status = Status.Draft,
      applicantId = authenticated.applicantId,
    }: { type?: ApplicationType; status?: Status; applicantId?: string } = {},
  ) {
    const caseNumber = randomUUID();
    await prisma.application.create({
      data: {
        caseNumber,
        title: `E2E ${run} ${suffix}`,
        applicantReference: caseNumber,
        type,
        status,
        trafficChanges: [TrafficChange.SpeedLimitWorkZone],
        applicant: { connect: { uuid: applicantId } },
      },
    });
    created.caseNumbers.push(caseNumber);
    const actor = await createActor(caseNumber, `Aktør ${caseNumber}`);
    return { caseNumber, actor };
  }

  const validContact = {
    name: 'Jens Jensen',
    availability: 'Evening',
    phoneNumber: '12345678',
    email: 'jens@example.com',
  };

  /**
   * Sends a create request to the contact persons endpoint.
   * @param body - Request body to send
   * @returns The pending supertest request
   */
  function post(body: object) {
    return request(app.getHttpServer())
      .post('/api/contact-persons')
      .set('Cookie', authenticated.cookie)
      .send(body);
  }

  beforeAll(async () => {
    vi.stubEnv('DATABASE_URL', databaseUrl);
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        forbidNonWhitelisted: true,
        transform: true,
        whitelist: true,
      }),
    );
    await app.init();
    prisma = app.get(PrismaService);
    authenticated = await createAuthenticatedApplicant(app);
  });

  afterAll(async () => {
    if (prisma) {
      const caseNumber = { in: created.caseNumbers };
      // Also collects the applicants, actors and addresses linked to them.
      const applications = await prisma.application.findMany({
        where: { caseNumber },
        select: {
          applicant: { select: { uuid: true, addressId: true } },
          actors: { select: { uuid: true, addressId: true } },
        },
      });
      for (const { applicant, actors } of applications) {
        if (applicant && applicant.uuid !== authenticated.applicantId) {
          created.applicantIds.push(applicant.uuid);
          if (applicant.addressId) created.addressIds.push(applicant.addressId);
        }
        for (const actor of actors) {
          created.actorIds.push(actor.uuid);
          created.addressIds.push(actor.addressId);
        }
      }
      await prisma.contactPerson.deleteMany({
        where: { applicationId: caseNumber },
      });
      await prisma.actor.deleteMany({
        where: { uuid: { in: created.actorIds } },
      });
      await prisma.application.deleteMany({ where: { caseNumber } });
      await prisma.applicant.deleteMany({
        where: { uuid: { in: created.applicantIds } },
      });
      await prisma.address.deleteMany({
        where: { uuid: { in: created.addressIds } },
      });
    }
    await authenticated?.cleanup();
    await app?.close();
    vi.unstubAllEnvs();
  });

  it('requires authentication for contact-person routes', async () => {
    await request(app.getHttpServer())
      .get('/api/contact-persons')
      .query({ applicationId: randomUUID() })
      .expect(401);
  });

  it("denies access to another applicant's contacts and application", async () => {
    const other = await createAuthenticatedApplicant(app);
    try {
      const { caseNumber, actor } = await createApplication('other-owner', {
        applicantId: other.applicantId,
      });
      await request(app.getHttpServer())
        .get('/api/contact-persons')
        .set('Cookie', authenticated.cookie)
        .query({ applicationId: caseNumber })
        .expect(404);
      await post({
        applicationId: caseNumber,
        actorId: actor.uuid,
        ...validContact,
      }).expect(404);
    } finally {
      await prisma.actor.deleteMany({
        where: { applications: { some: { applicantId: other.applicantId } } },
      });
      await other.cleanup();
    }
  });

  it('creates, lists, updates and deletes a contact person (UC-031, UC-033, UC-032)', async () => {
    const { caseNumber, actor } = await createApplication('crud');

    const createResponse = await post({
      applicationId: caseNumber,
      actorId: actor.uuid,
      ...validContact,
    }).expect(201);
    const contact = createResponse.body;
    expect(contact).toMatchObject({
      applicationId: caseNumber,
      actorId: actor.uuid,
      ...validContact,
    });

    const listResponse = await request(app.getHttpServer())
      .get('/api/contact-persons')
      .set('Cookie', authenticated.cookie)
      .query({ applicationId: caseNumber })
      .expect(200);
    expect(listResponse.body).toEqual({
      application: { caseNumber, type: 'ExcavationPermit', status: 'Draft' },
      contactPersons: [contact],
    });

    const updateResponse = await request(app.getHttpServer())
      .patch(`/api/contact-persons/${contact.uuid}`)
      .set('Cookie', authenticated.cookie)
      .send({ name: 'Ny Kontakt', phoneNumber: '87654321' })
      .expect(200);
    expect(updateResponse.body).toMatchObject({
      name: 'Ny Kontakt',
      phoneNumber: '87654321',
      availability: 'Evening',
    });

    // The last contact person cannot be deleted (UC-032 F1).
    await request(app.getHttpServer())
      .delete(`/api/contact-persons/${contact.uuid}`)
      .set('Cookie', authenticated.cookie)
      .expect(400)
      .expect(({ body }) => {
        expect(body.code).toBe('LAST_CONTACT_PERSON');
      });

    await post({
      applicationId: caseNumber,
      actorId: actor.uuid,
      ...validContact,
      phoneNumber: '22334455',
      email: 'anden@example.com',
    }).expect(201);
    await request(app.getHttpServer())
      .delete(`/api/contact-persons/${contact.uuid}`)
      .set('Cookie', authenticated.cookie)
      .expect(204);
    await request(app.getHttpServer())
      .get(`/api/contact-persons/${contact.uuid}`)
      .set('Cookie', authenticated.cookie)
      .expect(404)
      .expect(({ body }) => {
        expect(body.code).toBe('CONTACT_PERSON_NOT_FOUND');
      });
  });

  it('allows several contact persons per actor and per application', async () => {
    const { caseNumber, actor } = await createApplication('multi');
    const secondActor = await createActor(caseNumber, `Aktør 2 ${run}`);

    for (const [actorId, name, phoneNumber, email] of [
      [actor.uuid, 'Jens Jensen', '11223344', 'jens@example.com'],
      [actor.uuid, 'Hanne Hansen', '22334455', 'hanne@example.com'],
      [secondActor.uuid, 'Jens Jensen', '33445566', 'jens2@example.com'],
    ]) {
      await post({
        applicationId: caseNumber,
        actorId,
        ...validContact,
        name,
        phoneNumber,
        email,
      }).expect(201);
    }

    const listResponse = await request(app.getHttpServer())
      .get('/api/contact-persons')
      .set('Cookie', authenticated.cookie)
      .query({ applicationId: caseNumber })
      .expect(200);
    const actorIds = listResponse.body.contactPersons.map(
      (contact: { actorId: string }) => contact.actorId,
    );
    expect(actorIds.filter((id: string) => id === actor.uuid)).toHaveLength(2);
    expect(actorIds).toContain(secondActor.uuid);
  });

  it('rejects a contact person identical to an existing one', async () => {
    const { caseNumber, actor } = await createApplication('dupe');
    const body = { applicationId: caseNumber, actorId: actor.uuid };

    await post({ ...body, ...validContact }).expect(201);
    const response = await post({
      ...body,
      ...validContact,
      email: ' jens@example.com ',
    }).expect(409);

    expect(response.body.code).toBe('CONTACT_PERSON_DUPLICATE');
  });

  it('rejects an email with a comma', async () => {
    const { caseNumber, actor } = await createApplication('comma');

    const response = await post({
      applicationId: caseNumber,
      actorId: actor.uuid,
      ...validContact,
      email: 'jens,jensen@example.com',
    }).expect(400);

    expect(response.body.invalidFields).toEqual(['email']);
  });

  it('removes spaces around the name and email', async () => {
    const { caseNumber, actor } = await createApplication('trim');

    const response = await post({
      applicationId: caseNumber,
      actorId: actor.uuid,
      ...validContact,
      name: '  Jens Jensen ',
      email: ' jens@example.com  ',
    }).expect(201);

    expect(response.body).toMatchObject({
      name: 'Jens Jensen',
      email: 'jens@example.com',
    });
  });

  it('rejects an actor that is not on the application', async () => {
    const { caseNumber } = await createApplication('actor-a');
    const { actor: otherActor } = await createApplication('actor-b');

    const response = await post({
      applicationId: caseNumber,
      actorId: otherActor.uuid,
      ...validContact,
    }).expect(404);
    expect(response.body.code).toBe('ACTOR_NOT_FOUND');
  });

  it('rejects a missing application', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/contact-persons')
      .set('Cookie', authenticated.cookie)
      .query({ applicationId: randomUUID() })
      .expect(404);
    expect(response.body.code).toBe('APPLICATION_NOT_FOUND');
  });

  it('rejects a list request without an applicationId', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/contact-persons')
      .set('Cookie', authenticated.cookie)
      .expect(400);
    expect(response.body.message).toEqual(['applicationId must be a UUID']);
  });

  it('rejects a list request with an applicationId that is not a UUID', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/contact-persons')
      .set('Cookie', authenticated.cookie)
      .query({ applicationId: 'DEV-GRAVE-1' })
      .expect(400);
    expect(response.body.message).toEqual(['applicationId must be a UUID']);
  });

  it('lists every invalid field (UC-031 F1 to F4)', async () => {
    const { caseNumber, actor } = await createApplication('invalid');

    const response = await post({
      applicationId: caseNumber,
      actorId: actor.uuid,
      name: ' ',
      phoneNumber: '1234567',
      email: 'jens@',
    }).expect(400);

    expect(response.body).toMatchObject({
      code: 'CONTACT_PERSON_INVALID',
      invalidFields: ['name', 'availability', 'phoneNumber', 'email'],
    });
  });

  it('rejects unknown fields through the controller ValidationPipe', async () => {
    const { caseNumber, actor } = await createApplication('unknown');

    await post({
      applicationId: caseNumber,
      actorId: actor.uuid,
      ...validContact,
      title: 'Not a contact person field',
    }).expect(400);
  });

  it('uses Day for road use applications and rejects a chosen availability (UC-031 A1)', async () => {
    const { caseNumber, actor } = await createApplication('road', {
      type: ApplicationType.RoadUsePermit,
    });

    const rejected = await post({
      applicationId: caseNumber,
      actorId: actor.uuid,
      ...validContact,
    }).expect(400);
    expect(rejected.body.code).toBe('CONTACT_PERSON_FIELDS_NOT_ALLOWED');

    const { availability: _, ...withoutAvailability } = validContact;
    const response = await post({
      applicationId: caseNumber,
      actorId: actor.uuid,
      ...withoutAvailability,
    }).expect(201);
    expect(response.body.availability).toBe('Day');
  });

  it('rejects changes when the application cannot be edited', async () => {
    const { caseNumber, actor } = await createApplication('approved', {
      status: Status.Approved,
    });

    const response = await post({
      applicationId: caseNumber,
      actorId: actor.uuid,
      ...validContact,
    }).expect(409);
    expect(response.body.code).toBe('APPLICATION_NOT_EDITABLE');
  });
});
