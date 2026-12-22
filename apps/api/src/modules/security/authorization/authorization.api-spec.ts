import { randomUUID } from 'node:crypto';
import {
  Controller,
  Get,
  type INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../../app.module.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { R2Service } from '../../r2/r2.service.js';
import { JwtService } from '../jwt/jwt.service.js';
import { RequireRoles } from './require-roles.decorator.js';

@Controller('authorization-probe')
class AuthorizationProbeController {
  /**
   * Exercises administrator-only authorization without adding a product endpoint.
   * @returns A successful authorization result.
   */
  @RequireRoles({ actors: ['ADMINISTRATOR'] })
  @Get('administrator')
  administrator(): string {
    return 'allowed';
  }

  /**
   * Exercises the current database municipal-superuser permission.
   * @returns A successful authorization result.
   */
  @RequireRoles({ actors: ['CASE_WORKER'], municipalSuperuser: true })
  @Get('superuser')
  superuser(): string {
    return 'allowed';
  }
}

// Fixtures are private to this suite and are deleted after verification.
/**
 * Defines the security test scenarios.
 * @returns Nothing after registering the tests.
 */
describe.skipIf(!process.env.DATABASE_URL)(
  'Authorization API (PostgreSQL)',
  () => {
    const prefix = `authorization-${randomUUID()}`;
    const applicants = [`${prefix}-owner`, `${prefix}-other`];
    const employee = `${prefix}-employee`;
    const administrator = `${prefix}-administrator`;
    const municipalityIds = [-192001, -192002];
    const cases = [`${prefix}-case-one`, `${prefix}-case-two`];
    const documents = [randomUUID(), randomUUID()];
    const actorId = randomUUID();
    const addressIds: string[] = [];
    const createdDrafts: string[] = [];
    const storage = { upload: vi.fn(), delete: vi.fn() };
    let app: INestApplication;
    let prisma: PrismaService;
    let jwt: JwtService;

    /**
     * Issues a real signed access cookie for a test principal.
     * @param subject - The fixture principal identifier.
     * @param actor - The fixture actor type.
     * @returns The signed access-cookie header.
     */
    function cookie(
      subject: string,
      actor: 'APPLICANT' | 'CASE_WORKER' | 'ADMINISTRATOR' = 'APPLICANT',
    ): string {
      return `sk_access=${jwt.createAccessToken({ subject, actor })}`;
    }

    /**
     * Initializes isolated fixtures before the security tests.
     * @returns A promise resolving after fixture setup.
     */
    beforeAll(async () => {
      const fixture = await Test.createTestingModule({
        imports: [AppModule],
        controllers: [AuthorizationProbeController],
      })
        .overrideProvider(R2Service)
        .useValue(storage)
        .compile();
      app = fixture.createNestApplication();
      app.setGlobalPrefix('api');
      app.useGlobalPipes(
        new ValidationPipe({
          whitelist: true,
          forbidNonWhitelisted: true,
          transform: true,
        }),
      );
      await app.init();
      prisma = fixture.get(PrismaService);
      jwt = fixture.get(JwtService);
      for (const [index, id] of municipalityIds.entries()) {
        const address = await prisma.address.create({
          data: {
            street: prefix,
            houseNumber: '1',
            postalCode: '5000',
            city: 'Test',
          },
        });
        addressIds.push(address.uuid);
        await prisma.municipality.create({
          data: {
            id,
            name: `${prefix}-${index}`,
            region: 'Test',
            email: 'test@example.com',
            phoneNumber: '12345678',
            addressId: address.uuid,
          },
        });
      }
      for (const [index, uuid] of applicants.entries()) {
        await prisma.applicant.create({
          data: {
            uuid,
            name: prefix,
            type: 'Private',
            email: `${uuid}@example.test`,
            phoneNumber: '12345678',
            mitIdKey: uuid,
          },
        });
        await prisma.application.create({
          data: {
            caseNumber: cases[index],
            title: prefix,
            applicantReference: '',
            type: 'RoadUsePermit',
            applicantId: uuid,
            municipalityId: municipalityIds[index],
            roadPermitDraft: {},
          },
        });
        await prisma.document.create({
          data: {
            uuid: documents[index],
            name: prefix,
            documentType: 'Other',
            url: 'https://example.com/test.pdf',
            r2ObjectKey: prefix,
            applicationId: cases[index],
          },
        });
      }
      const actorAddress = await prisma.address.create({
        data: {
          street: prefix,
          houseNumber: '2',
          postalCode: '5000',
          city: 'Test',
        },
      });
      addressIds.push(actorAddress.uuid);
      await prisma.actor.create({
        data: {
          uuid: actorId,
          name: prefix,
          phoneNumber: '12345678',
          email: 'test@example.com',
          role: 'Private',
          addressId: actorAddress.uuid,
          applications: { connect: { caseNumber: cases[0] } },
        },
      });
      await prisma.caseWorker.create({
        data: {
          employeeNumber: employee,
          name: prefix,
          email: 'test@example.com',
          phoneNumber: '12345678',
          municipalityId: municipalityIds[0],
        },
      });
      await prisma.administrator.create({
        data: {
          uuid: administrator,
          name: prefix,
          email: `${prefix}@example.com`,
          passwordHash: 'unused-fixture',
        },
      });
    }, 30000);

    /**
     * Restores test state and releases security test fixtures.
     * @returns A promise resolving after fixture cleanup.
     */
    afterAll(async () => {
      if (prisma) {
        await prisma.actor.deleteMany({ where: { uuid: actorId } });
        await prisma.application.deleteMany({
          where: { caseNumber: { in: [...cases, ...createdDrafts] } },
        });
        await prisma.applicant.deleteMany({
          where: { uuid: { in: applicants } },
        });
        await prisma.auditLog.deleteMany({
          where: { actorEmployeeNumber: employee },
        });
        await prisma.caseWorker.deleteMany({
          where: { employeeNumber: employee },
        });
        await prisma.administrator.deleteMany({
          where: { uuid: administrator },
        });
        await prisma.municipality.deleteMany({
          where: { id: { in: municipalityIds } },
        });
        await prisma.address.deleteMany({
          where: { uuid: { in: addressIds } },
        });
      }
      await app?.close();
    }, 30000);

    /**
     * Requires authentication and an explicit policy (the selected value).
     * @param options - The values for this parameterized scenario.
     * @returns A promise resolving after the assertions complete.
     */
    it.each([
      {
        path: `/api/documents/${documents[0]}`,
        authenticated: false,
        status: 401,
      },
      { path: '/api/applications', authenticated: false, status: 401 },
      { path: '/api/applications', authenticated: true, status: 200 },
      { path: '/api/road-permit/applicants', authenticated: true, status: 403 },
    ])(
      'requires authentication and an explicit policy ($path)',
      async ({ path, authenticated, status }) => {
        // Arrange
        const operation = request(app.getHttpServer()).get(path);
        if (authenticated) operation.set('Cookie', cookie(applicants[0]));

        // Act
        const response = await operation;

        // Assert
        expect(response.status).toBe(status);
      },
    );

    /**
     * Keeps applicant document access within ownership (the selected value the selected value).
     * @param options - The values for this parameterized scenario.
     * @returns A promise resolving after the assertions complete.
     */
    it.each([
      { method: 'get', path: `/api/documents/${documents[0]}`, status: 200 },
      { method: 'get', path: `/api/documents/${documents[1]}`, status: 404 },
      {
        method: 'get',
        path: `/api/documents?applicationId=${cases[1]}`,
        status: 404,
      },
      { method: 'delete', path: `/api/documents/${documents[1]}`, status: 404 },
      { method: 'post', path: '/api/documents', status: 404 },
    ] as const)(
      'keeps applicant document access within ownership ($method $path)',
      async ({ method, path, status }) => {
        // Arrange
        storage.upload.mockClear();
        storage.delete.mockClear();
        const operation = request(app.getHttpServer())
          [method](path)
          .set('Cookie', cookie(applicants[0]));
        if (method === 'post') {
          operation
            .field('applicationId', cases[1])
            .field('name', 'Forbidden')
            .field('documentType', 'Other')
            .attach('file', Buffer.from('PDF'), {
              filename: 'test.pdf',
              contentType: 'application/pdf',
            });
        }

        // Act
        const response = await operation;

        // Assert
        expect(response.status).toBe(status);
        expect(storage.upload).not.toHaveBeenCalled();
        expect(storage.delete).not.toHaveBeenCalled();
      },
    );

    /**
     * Uses the case worker current municipality (the selected value, document: the selected value).
     * @param options - The values for this parameterized scenario.
     * @returns A promise resolving after the assertions complete.
     */
    it.each([
      { municipalityIndex: 0, documentIndex: 0, status: 200 },
      { municipalityIndex: 0, documentIndex: 1, status: 404 },
      { municipalityIndex: 1, documentIndex: 0, status: 404 },
      { municipalityIndex: 1, documentIndex: 1, status: 200 },
    ])(
      'uses the case worker current municipality ($municipalityIndex, document: $documentIndex)',
      async ({ municipalityIndex, documentIndex, status }) => {
        // Arrange
        const worker = cookie(employee, 'CASE_WORKER');
        await prisma.caseWorker.update({
          where: { employeeNumber: employee },
          data: { municipalityId: municipalityIds[municipalityIndex] },
        });

        // Act
        const response = await request(app.getHttpServer())
          .get(`/api/documents/${documents[documentIndex]}`)
          .set('Cookie', worker);

        // Assert
        expect(response.status).toBe(status);
      },
    );

    /**
     * Checks every application linked to an actor (the selected value the selected value, shared: the selected value).
     * @param options - The values for this parameterized scenario.
     * @returns A promise resolving after the assertions complete.
     */
    it.each([
      {
        shared: false,
        method: 'get',
        path: `/api/actors/${actorId}`,
        status: 200,
      },
      {
        shared: true,
        method: 'get',
        path: `/api/actors/${actorId}`,
        status: 404,
      },
      {
        shared: true,
        method: 'patch',
        path: `/api/actors/${actorId}`,
        status: 404,
      },
      {
        shared: true,
        method: 'delete',
        path: `/api/actors/${actorId}`,
        status: 404,
      },
      { shared: true, method: 'get', path: '/api/actors', status: 200 },
    ] as const)(
      'checks every application linked to an actor ($method $path, shared: $shared)',
      async ({ shared, method, path, status }) => {
        // Arrange
        await prisma.actor.update({
          where: { uuid: actorId },
          data: {
            applications: {
              /**
               * Maps a fixture value to its expected representation.
               * @param caseNumber - The fixture value used by this operation.
               * @returns The mapped fixture value.
               */
              set: (shared ? cases : [cases[0]]).map((caseNumber) => ({
                caseNumber,
              })),
            },
          },
        });
        const operation = request(app.getHttpServer())
          [method](path)
          .set('Cookie', cookie(applicants[0]));
        if (method === 'patch') operation.send({ name: 'Forbidden' });

        // Act
        const response = await operation;

        // Assert
        expect(response.status).toBe(status);
        if (path === '/api/actors') {
          expect(response.body).not.toEqual(
            expect.arrayContaining([
              expect.objectContaining({ uuid: actorId }),
            ]),
          );
        }
      },
    );

    /**
     * Binds draft ownership to the authenticated applicant.
     * @returns A promise resolving after the assertions complete.
     */
    it('binds draft ownership to the authenticated applicant', async () => {
      // Arrange
      const owner = cookie(applicants[0]);

      // Act
      const response = await request(app.getHttpServer())
        .post('/api/road-permit')
        .set('Cookie', owner)
        .send({});
      createdDrafts.push(response.body.caseNumber);

      // Assert
      expect(response.status).toBe(201);
      const draft = await prisma.application.findUniqueOrThrow({
        where: { caseNumber: response.body.caseNumber },
      });
      expect(draft.applicantId).toBe(applicants[0]);
    });

    /**
     * Rejects another applicant draft the selected value.
     * @param options - The values for this parameterized scenario.
     * @returns A promise resolving after the assertions complete.
     */
    it.each([
      { method: 'get', status: 404 },
      { method: 'patch', status: 409 },
    ] as const)(
      'rejects another applicant draft $method',
      async ({ method, status }) => {
        // Arrange
        const caseNumber = `${prefix}-draft-${method}`;
        await prisma.application.create({
          data: {
            caseNumber,
            title: '',
            applicantReference: '',
            type: 'RoadUsePermit',
            applicantId: applicants[0],
            roadPermitDraft: {},
          },
        });
        createdDrafts.push(caseNumber);
        const operation = request(app.getHttpServer())
          [method](`/api/road-permit/${caseNumber}`)
          .set('Cookie', cookie(applicants[1]));
        if (method === 'patch') operation.send({ title: 'Forbidden' });

        // Act
        const response = await operation;

        // Assert
        expect(response.status).toBe(status);
        const draft = await prisma.application.findUniqueOrThrow({
          where: { caseNumber },
        });
        expect(draft.title).toBe('');
      },
    );

    /**
     * Requires the administrator actor (the selected value).
     * @param options - The values for this parameterized scenario.
     * @returns A promise resolving after the assertions complete.
     */
    it.each([
      { actor: 'APPLICANT', status: 403 },
      { actor: 'ADMINISTRATOR', status: 200 },
    ] as const)(
      'requires the administrator actor ($actor)',
      async ({ actor, status }) => {
        // Arrange
        const principal = actor === 'APPLICANT' ? applicants[0] : administrator;
        const accessCookie = cookie(principal, actor);

        // Act
        const response = await request(app.getHttpServer())
          .get('/api/authorization-probe/administrator')
          .set('Cookie', accessCookie);

        // Assert
        expect(response.status).toBe(status);
      },
    );

    /**
     * Uses the current database superuser flag.
     * @param isSuperUser - The fixture value used by this operation.
     * @returns A promise resolving after the assertions complete.
     */
    it.each([false, true, false])(
      'uses the current database superuser flag (%s)',
      async (isSuperUser) => {
        // Arrange
        const worker = cookie(employee, 'CASE_WORKER');
        await prisma.caseWorker.update({
          where: { employeeNumber: employee },
          data: { isSuperUser },
        });

        // Act
        const response = await request(app.getHttpServer())
          .get('/api/authorization-probe/superuser')
          .set('Cookie', worker);

        // Assert
        expect(response.status).toBe(isSuperUser ? 200 : 403);
      },
    );

    /**
     * Checks self-service isolation and partial updates for each staff role.
     * @param options - Profile route and signed-in staff account.
     * @returns A promise resolving after the profile assertions.
     */
    it.each([
      { path: '/api/case-workers/me', subject: employee, actor: 'CASE_WORKER' },
      {
        path: '/api/administrators/me',
        subject: administrator,
        actor: 'ADMINISTRATOR',
      },
    ] as const)(
      'protects GET and PATCH $path',
      async ({ path, subject, actor }) => {
        const api = request(app.getHttpServer());
        const access = cookie(subject, actor);
        for (const method of ['get', 'patch'] as const) {
          await api[method](path).expect(401);
          await api[method](path)
            .set('Cookie', cookie(applicants[0]))
            .expect(403);
        }
        const original = await api
          .get(path)
          .set('Cookie', access)
          .expect('Cache-Control', 'no-store')
          .expect(200);
        expect(original.body).not.toHaveProperty('passwordHash');
        expect(original.body).toMatchObject(
          actor === 'CASE_WORKER'
            ? { employeeNumber: employee }
            : { uuid: administrator },
        );
        await api
          .patch(path)
          .set('Cookie', access)
          .send({ isSuperUser: true })
          .expect(400);
        await api
          .patch(path)
          .set('Cookie', access)
          .send({ email: null })
          .expect(400);
        const changes =
          actor === 'CASE_WORKER'
            ? { phoneNumber: '87654321' }
            : { name: 'New Name' };
        if (actor === 'CASE_WORKER') {
          await api
            .patch(path)
            .set('Cookie', access)
            .send({ ...changes, name: 'New Name' })
            .expect(400);
          await api
            .patch(path)
            .set('Cookie', access)
            .send({ ...changes, email: 'other@example.test' })
            .expect(400);
        }
        const updated = await api
          .patch(path)
          .set('Cookie', access)
          .send(changes)
          .expect(200);
        expect(updated.body).toEqual({ ...original.body, ...changes });
        await api.get(path).set('Cookie', access).expect(200, updated.body);
      },
    );

    /**
     * Rejects a still-signed token after applicant deactivation.
     * @returns A promise resolving after the assertions complete.
     */
    it('rejects a still-signed token after applicant deactivation', async () => {
      // Arrange
      const applicant = cookie(applicants[1]);
      await prisma.applicant.update({
        where: { uuid: applicants[1] },
        data: { isActive: false },
      });

      // Act
      const response = await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('Cookie', applicant);

      // Assert
      expect(response.status).toBe(401);
    });

    /**
     * Rejects a still-signed token after principal deletion.
     * @returns A promise resolving after the assertions complete.
     */
    it('rejects a still-signed token after principal deletion', async () => {
      // Arrange
      const admin = cookie(administrator, 'ADMINISTRATOR');
      await prisma.administrator.delete({ where: { uuid: administrator } });

      // Act
      const response = await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('Cookie', admin);

      // Assert
      expect(response.status).toBe(401);
    });
  },
);
