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
            email: 'test@example.com',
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
          passwordHash: 'unused-sso-fixture',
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

    afterAll(async () => {
      if (prisma) {
        await prisma.actor.deleteMany({ where: { uuid: actorId } });
        await prisma.application.deleteMany({
          where: { caseNumber: { in: [...cases, ...createdDrafts] } },
        });
        await prisma.applicant.deleteMany({
          where: { uuid: { in: applicants } },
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

    it('requires authentication and denies routes without an explicit policy', async () => {
      await request(app.getHttpServer())
        .get(`/api/documents/${documents[0]}`)
        .expect(401);
      await request(app.getHttpServer())
        .get('/api/applications')
        .set('Cookie', cookie(applicants[0]))
        .expect(403);
    });

    it('keeps document reads, lists, uploads, and deletes inside applicant ownership', async () => {
      const owner = cookie(applicants[0]);
      await request(app.getHttpServer())
        .get(`/api/documents/${documents[0]}`)
        .set('Cookie', owner)
        .expect(200);
      await request(app.getHttpServer())
        .get(`/api/documents/${documents[1]}`)
        .set('Cookie', owner)
        .expect(404);
      await request(app.getHttpServer())
        .get(`/api/documents?applicationId=${cases[1]}`)
        .set('Cookie', owner)
        .expect(404);
      await request(app.getHttpServer())
        .delete(`/api/documents/${documents[1]}`)
        .set('Cookie', owner)
        .expect(404);
      await request(app.getHttpServer())
        .post('/api/documents')
        .set('Cookie', owner)
        .field('applicationId', cases[1])
        .field('name', 'Forbidden')
        .field('documentType', 'Other')
        .attach('file', Buffer.from('PDF'), {
          filename: 'test.pdf',
          contentType: 'application/pdf',
        })
        .expect(404);
      expect(storage.upload).not.toHaveBeenCalled();
      expect(storage.delete).not.toHaveBeenCalled();
    });

    it('uses the case worker current municipality for resource access', async () => {
      const worker = cookie(employee, 'CASE_WORKER');
      await request(app.getHttpServer())
        .get(`/api/documents/${documents[0]}`)
        .set('Cookie', worker)
        .expect(200);
      await request(app.getHttpServer())
        .get(`/api/documents/${documents[1]}`)
        .set('Cookie', worker)
        .expect(404);
      await prisma.caseWorker.update({
        where: { employeeNumber: employee },
        data: { municipalityId: municipalityIds[1] },
      });
      await request(app.getHttpServer())
        .get(`/api/documents/${documents[0]}`)
        .set('Cookie', worker)
        .expect(404);
      await request(app.getHttpServer())
        .get(`/api/documents/${documents[1]}`)
        .set('Cookie', worker)
        .expect(200);
      await prisma.caseWorker.update({
        where: { employeeNumber: employee },
        data: { municipalityId: municipalityIds[0] },
      });
    });

    it('rejects shared actors when another linked application is outside scope', async () => {
      const owner = cookie(applicants[0]);
      await request(app.getHttpServer())
        .get(`/api/actors/${actorId}`)
        .set('Cookie', owner)
        .expect(200);
      await prisma.actor.update({
        where: { uuid: actorId },
        data: { applications: { connect: { caseNumber: cases[1] } } },
      });
      await request(app.getHttpServer())
        .get(`/api/actors/${actorId}`)
        .set('Cookie', owner)
        .expect(404);
      await request(app.getHttpServer())
        .patch(`/api/actors/${actorId}`)
        .set('Cookie', owner)
        .send({ name: 'Forbidden' })
        .expect(404);
      await request(app.getHttpServer())
        .delete(`/api/actors/${actorId}`)
        .set('Cookie', owner)
        .expect(404);
      const response = await request(app.getHttpServer())
        .get('/api/actors')
        .set('Cookie', owner)
        .expect(200);
      expect(response.body).not.toEqual(
        expect.arrayContaining([expect.objectContaining({ uuid: actorId })]),
      );
    });

    it('binds draft ownership and rejects another applicant read or write', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/road-permit')
        .set('Cookie', cookie(applicants[0]))
        .send({})
        .expect(201);
      createdDrafts.push(response.body.caseNumber);
      const draft = await prisma.application.findUniqueOrThrow({
        where: { caseNumber: response.body.caseNumber },
      });
      expect(draft.applicantId).toBe(applicants[0]);
      await request(app.getHttpServer())
        .get(`/api/road-permit/${draft.caseNumber}`)
        .set('Cookie', cookie(applicants[1]))
        .expect(404);
      await request(app.getHttpServer())
        .patch(`/api/road-permit/${draft.caseNumber}`)
        .set('Cookie', cookie(applicants[1]))
        .send({ title: 'Forbidden' })
        .expect(409);
      expect(
        (
          await prisma.application.findUniqueOrThrow({
            where: { caseNumber: draft.caseNumber },
          })
        ).title,
      ).toBe('');
    });

    it('requires administrator actor and the current database superuser flag', async () => {
      const worker = cookie(employee, 'CASE_WORKER');
      await request(app.getHttpServer())
        .get('/api/authorization-probe/administrator')
        .set('Cookie', cookie(applicants[0]))
        .expect(403);
      await request(app.getHttpServer())
        .get('/api/authorization-probe/administrator')
        .set('Cookie', cookie(administrator, 'ADMINISTRATOR'))
        .expect(200);
      await request(app.getHttpServer())
        .get('/api/authorization-probe/superuser')
        .set('Cookie', worker)
        .expect(403);
      await prisma.caseWorker.update({
        where: { employeeNumber: employee },
        data: { isSuperUser: true },
      });
      await request(app.getHttpServer())
        .get('/api/authorization-probe/superuser')
        .set('Cookie', worker)
        .expect(200);
      await prisma.caseWorker.update({
        where: { employeeNumber: employee },
        data: { isSuperUser: false },
      });
      await request(app.getHttpServer())
        .get('/api/authorization-probe/superuser')
        .set('Cookie', worker)
        .expect(403);
    });

    it('rejects a still-signed token after applicant deactivation or principal deletion', async () => {
      const applicant = cookie(applicants[1]);
      await prisma.applicant.update({
        where: { uuid: applicants[1] },
        data: { isActive: false },
      });
      await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('Cookie', applicant)
        .expect(401);
      const admin = cookie(administrator, 'ADMINISTRATOR');
      await prisma.administrator.delete({ where: { uuid: administrator } });
      await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('Cookie', admin)
        .expect(401);
    });
  },
);
