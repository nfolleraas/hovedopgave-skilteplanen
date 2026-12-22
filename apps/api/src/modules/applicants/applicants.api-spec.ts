import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../../app.module.js';
import { createApiValidationPipe } from '../../common/api-validation.pipe.js';
import { authConfig } from '../../config/auth.config.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { R2Service } from '../r2/r2.service.js';
import { JwtService } from '../security/jwt/jwt.service.js';

describe('Applicants API', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const registrations: string[] = [];

  /**
   * Creates the cookie a verified MitID applicant would receive.
   * @param cvrNumber - The verified CVR for a business registration.
   * @returns The signed onboarding cookie.
   */
  async function onboardingCookie(cvrNumber?: string): Promise<string> {
    const applicantType = cvrNumber ? 'Business' : 'Private';
    const pending = await prisma.pendingRegistration.create({
      data: {
        applicantType,
        provider: 'SIGNICAT',
        externalIdentityKey: randomUUID(),
        cvrNumber,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    registrations.push(pending.uuid);
    const token = app.get(JwtService).createOnboardingToken({
      applicantType,
      pendingRegistrationId: pending.uuid,
    });
    return `${authConfig.cookies.accessName}=${token}`;
  }

  afterEach(async () => {
    await prisma.pendingRegistration.deleteMany({
      where: { uuid: { in: registrations.splice(0) } },
    });
  });

  beforeAll(
    /**
     * Starts the API with storage isolated from external services.
     * @returns A promise that resolves when the test application is ready
     */ async (): Promise<void> => {
      const moduleFixture: TestingModule = await Test.createTestingModule({
        imports: [AppModule],
      })
        .overrideProvider(R2Service)
        .useValue({ upload: vi.fn(), delete: vi.fn() })
        .compile();

      app = moduleFixture.createNestApplication();
      app.useGlobalPipes(createApiValidationPipe());
      await app.init();
      prisma = app.get(PrismaService);
    },
  );

  afterAll(
    /**
     * Closes the application if setup completed successfully.
     * @returns A promise that resolves after application cleanup
     */ async (): Promise<void> => {
      await app?.close();
    },
  );

  /**
   * Verifies status history, read persistence and applicant isolation.
   * @returns Nothing
   */
  async function checkNotifications(): Promise<void> {
    const inbox = '/applicants/notifications';
    const caseNumber = randomUUID();
    const applicant = await prisma.applicant.create({
      data: {
        name: 'Test',
        type: 'Private',
        mitIdKey: randomUUID(),
        phoneNumber: '12345678',
        email: `${caseNumber}@example.test`,
        applications: {
          create: {
            caseNumber,
            title: 'Stillads',
            type: 'RoadUsePermit',
            applicantReference: 'Ref',
          },
        },
      },
    });
    try {
      const jwt = app.get(JwtService);
      const client = request
        .agent(app.getHttpServer())
        .set(
          'Cookie',
          `${authConfig.cookies.accessName}=${jwt.createAccessToken({ actor: 'APPLICANT', subject: applicant.uuid })}`,
        );
      for (const status of [
        'InProgress',
        'ChangeRequired',
        'ChangeRequired',
        'Approved',
        'Rejected',
      ] as const) {
        await prisma.application.update({
          where: { caseNumber },
          data: {
            status,
            rejectionReason: status === 'Rejected' ? 'Ugyldig periode' : null,
          },
        });
      }
      expect(
        await prisma.notification.count({
          where: { applicationId: caseNumber, message: 'ChangeRequired' },
        }),
      ).toBe(0);
      const legacy = await prisma.notification.create({
        data: {
          applicantId: applicant.uuid,
          applicationId: caseNumber,
          message: 'ChangeRequired',
        },
      });
      await client.patch(`${inbox}/${legacy.uuid}/read`).expect(404);
      await client.get(`${inbox}/${legacy.uuid}/application`).expect(404);
      const updates = await client.get(inbox).expect(200);
      expect(updates.body).toHaveLength(2);
      expect(updates.body).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ message: 'Approved' }),
          expect.objectContaining({
            message: 'Rejected',
            rejectionReason: 'Ugyldig periode',
          }),
        ]),
      );
      const path = `${inbox}/${updates.body[0].uuid}`;
      await client.patch(`${path}/read`).expect(204);
      await client.get(`${path}/application`).expect(200);
      expect((await client.get(inbox)).body[0].isRead).toBe(true);
      const other = await prisma.applicant.create({
        data: {
          name: 'Other',
          type: 'Private',
          mitIdKey: randomUUID(),
          phoneNumber: '12345678',
          email: `other-${caseNumber}@example.test`,
        },
      });
      try {
        client.set(
          'Cookie',
          `${authConfig.cookies.accessName}=${jwt.createAccessToken({ actor: 'APPLICANT', subject: other.uuid })}`,
        );
        await client.get(inbox).expect(200, []);
        await client.patch(`${path}/read`).expect(404);
        await client.get(`${path}/application`).expect(404);
      } finally {
        await prisma.applicant.delete({ where: { uuid: other.uuid } });
      }
    } finally {
      await prisma.application.delete({ where: { caseNumber } });
      await prisma.applicant.delete({ where: { uuid: applicant.uuid } });
    }
  }

  it(
    'limits notifications and case access to their recipient',
    checkNotifications,
  );

  it('updates only the signed-in applicant’s profile and rejects invalid input', async () => {
    const email = `profile-e2e-${randomUUID()}@example.com`;
    const applicant = await prisma.applicant.create({
      data: {
        name: 'Original name',
        type: 'Private',
        mitIdKey: randomUUID(),
        phoneNumber: '12345678',
        email,
        address: {
          create: {
            street: 'Vestergade',
            houseNumber: '1',
            postalCode: '8000',
            city: 'Aarhus C',
          },
        },
      },
    });

    try {
      const token = app.get(JwtService).createAccessToken({
        subject: applicant.uuid,
        actor: 'APPLICANT',
      });
      const api = request
        .agent(app.getHttpServer())
        .set('Cookie', `${authConfig.cookies.accessName}=${token}`);
      const path = '/applicants/me';
      const update = { name: 'Updated name', email, phoneNumber: '87654321' };
      const pending = await onboardingCookie();
      await request(app.getHttpServer())
        .get(path)
        .set('Cookie', pending)
        .expect(401);
      await request(app.getHttpServer())
        .patch(path)
        .set('Cookie', pending)
        .send(update)
        .expect(401);
      await request(app.getHttpServer()).get(path).expect(401);
      await request(app.getHttpServer()).patch(path).send(update).expect(401);
      const invalid = await api
        .patch(path)
        .send({ ...update, phoneNumber: '123' })
        .expect(400);
      expect(invalid.body.fields).toEqual(['phoneNumber']);
      expect(
        await prisma.auditLog.count({
          where: { targetApplicantId: applicant.uuid },
        }),
      ).toBe(0);

      const original = await api.get(path).expect(200);
      expect(original.body).toEqual({
        name: 'Original name',
        email,
        phoneNumber: '12345678',
        type: 'Private',
        cvrNumber: null,
      });

      await api
        .patch(path)
        .send({ ...update, cvrNumber: '12345678' })
        .expect(400);

      const invalidType = await api
        .patch(path)
        .send({ ...update, type: 'Business' })
        .expect(400);
      expect(invalidType.body.fields).toEqual(['type']);

      const result = await api
        .patch(path)
        .send({ name: update.name, phoneNumber: update.phoneNumber })
        .expect(200);
      expect(result.body).toEqual({
        ...update,
        type: 'Private',
        cvrNumber: null,
      });
      const saved = await prisma.applicant.findUniqueOrThrow({
        where: { uuid: applicant.uuid },
      });
      expect(saved).toMatchObject({
        ...update,
        type: 'Private',
        cvrNumber: null,
      });
      expect(
        await prisma.auditLog.findMany({
          where: { targetApplicantId: applicant.uuid },
        }),
      ).toEqual([
        expect.objectContaining({
          action: 'applicant.updated',
          actorApplicantId: applicant.uuid,
          createdAt: expect.any(Date),
          details: {
            actorSource: 'authenticatedApplicant',
            applicantName: update.name,
            type: 'Private',
          },
        }),
      ]);
    } finally {
      await prisma.auditLog.deleteMany({
        where: { targetApplicantId: applicant.uuid },
      });
      await prisma.applicant.delete({ where: { uuid: applicant.uuid } });
      if (applicant.addressId) {
        await prisma.address.delete({ where: { uuid: applicant.addressId } });
      }
    }
  });

  it('creates an applicant and accepts its onboarding token only once', async () => {
    const email = `applicant-e2e-${randomUUID()}@example.com`;
    const cookie = await onboardingCookie();
    const input = {
      name: 'Test Applicant',
      type: 'private',
      phoneNumber: '12345678',
      email,
      address: {
        street: 'Vestergade',
        houseNumber: '1',
        postalCode: '8000',
        city: 'Aarhus C',
      },
    };

    try {
      const client = request(app.getHttpServer());
      await client.post('/applicants').send(input).expect(401);
      const response = await client
        .post('/applicants')
        .set('Cookie', cookie)
        .send(input)
        .expect(202, { status: 'received' });
      const cookies = response.headers['set-cookie'];
      expect(cookies).toEqual([
        expect.stringContaining(authConfig.cookies.accessName),
        expect.stringContaining(authConfig.cookies.refreshName),
      ]);
      await client
        .post('/applicants')
        .set('Cookie', cookie)
        .send(input)
        .expect(401);

      const savedApplicant = await prisma.applicant.findFirstOrThrow({
        where: { email },
        include: { address: true },
      });
      const applicantUuid = savedApplicant.uuid;
      expect(
        await prisma.auditLog.findMany({
          where: { targetApplicantId: applicantUuid },
        }),
      ).toEqual([
        expect.objectContaining({
          action: 'applicant.created',
          actorApplicantId: null,
          createdAt: expect.any(Date),
          details: { applicantName: 'Test Applicant', type: 'Private' },
        }),
      ]);

      expect(savedApplicant).toMatchObject({
        name: 'Test Applicant',
        email,
        address: {
          street: 'Vestergade',
          houseNumber: '1',
          postalCode: '8000',
          city: 'Aarhus C',
        },
      });
    } finally {
      const savedApplicant = await prisma.applicant.findFirst({
        where: { email },
        select: { uuid: true, addressId: true },
      });

      if (savedApplicant) {
        await prisma.auditLog.deleteMany({
          where: { targetApplicantId: savedApplicant.uuid },
        });
        await prisma.applicant.delete({ where: { uuid: savedApplicant.uuid } });
        if (savedApplicant.addressId) {
          await prisma.address.deleteMany({
            where: {
              uuid: savedApplicant.addressId,
              applicants: { none: {} },
              municipality: null,
            },
          });
        }
      }
    }
  });

  it('reuses an address for two applicants', async () => {
    const email = `address-${randomUUID()}@example.com`;
    const secondEmail = `second-${email}`;
    const client = request(app.getHttpServer());
    const input = {
      name: 'Test Applicant',
      type: 'private',
      phoneNumber: '12345678',
      email,
      address: {
        street: 'Vestergade',
        houseNumber: '2',
        postalCode: '8000',
        city: 'Aarhus C',
      },
    };

    try {
      await Promise.all([
        client
          .post('/applicants')
          .set('Cookie', await onboardingCookie())
          .send(input)
          .expect(202, { status: 'received' }),
        client
          .post('/applicants')
          .set('Cookie', await onboardingCookie())
          .send({ ...input, email: secondEmail })
          .expect(202, { status: 'received' }),
      ]);
      const applicants = await prisma.applicant.findMany({
        where: { email: { in: [email, secondEmail] } },
        select: { addressId: true },
      });
      expect(applicants).toHaveLength(2);
      expect(applicants[0]?.addressId).toEqual(expect.any(String));
      expect(applicants[1]?.addressId).toBe(applicants[0]?.addressId);
    } finally {
      const where = { email: { in: [email, secondEmail] } };
      const fixtures = await prisma.applicant.findMany({
        where,
        select: { uuid: true, addressId: true },
      });
      await prisma.auditLog.deleteMany({
        where: { targetApplicantId: { in: fixtures.map(({ uuid }) => uuid) } },
      });
      await prisma.applicant.deleteMany({ where });
      await prisma.address.deleteMany({
        where: {
          uuid: {
            in: fixtures.flatMap(({ addressId }) =>
              addressId ? [addressId] : [],
            ),
          },
          applicants: { none: {} },
          municipality: null,
        },
      });
    }
  });

  it('rejects duplicate applicants by email (case-insensitive)', async () => {
    const email = `Applicant-E2E-${randomUUID()}@Example.com`;
    const normalizedEmail = email.toLowerCase();

    try {
      await request(app.getHttpServer())
        .post('/applicants')
        .set('Cookie', await onboardingCookie())
        .send({
          name: 'Test Applicant',
          type: 'private',
          phoneNumber: '12345678',
          email,
          address: {
            street: 'Vestergade',
            houseNumber: '1',
            postalCode: '8000',
            city: 'Aarhus C',
          },
        })
        .expect(202, { status: 'received' });

      const duplicate = await request(app.getHttpServer())
        .post('/applicants')
        .set('Cookie', await onboardingCookie())
        .send({
          name: 'Second Test Applicant',
          type: 'private',
          phoneNumber: '87654321',
          email: normalizedEmail,
          address: {
            street: 'Vestergade',
            houseNumber: '2',
            postalCode: '8000',
            city: 'Aarhus C',
          },
        })
        .expect(202, { status: 'received' });
      expect(duplicate.headers['set-cookie']).toBeUndefined();
      expect(
        await prisma.applicant.count({ where: { email: normalizedEmail } }),
      ).toBe(1);
    } finally {
      const savedApplicant = await prisma.applicant.findFirst({
        where: { email: normalizedEmail },
        select: { uuid: true, addressId: true },
      });

      if (savedApplicant) {
        await prisma.auditLog.deleteMany({
          where: { targetApplicantId: savedApplicant.uuid },
        });
        await prisma.applicant.delete({ where: { uuid: savedApplicant.uuid } });
        if (savedApplicant.addressId) {
          await prisma.address.deleteMany({
            where: {
              uuid: savedApplicant.addressId,
              applicants: { none: {} },
              municipality: null,
            },
          });
        }
      }
    }
  });

  it('rejects duplicate business applicants by CVR number', async () => {
    const email = `applicant-e2e-${randomUUID()}@example.com`;
    const cvrNumber = String(Math.floor(10000000 + Math.random() * 90000000));

    try {
      const cookie = await onboardingCookie(cvrNumber);
      const session = await request(app.getHttpServer())
        .get('/auth/me')
        .set('Cookie', cookie)
        .expect(200);
      expect(session.body).toEqual({
        subject: expect.any(String),
        actor: 'APPLICANT',
        tokenUse: 'ONBOARDING',
        applicantType: 'Business',
        cvrNumber,
      });
      const created = await request(app.getHttpServer())
        .post('/applicants')
        .set('Cookie', cookie)
        .send({
          name: 'Test Business Applicant',
          type: 'business',
          phoneNumber: '12345678',
          email,
          cvrNumber,
          address: {
            street: 'Vestergade',
            houseNumber: '1',
            postalCode: '8000',
            city: 'Aarhus C',
          },
        })
        .expect(202, { status: 'received' });

      await request(app.getHttpServer())
        .get('/auth/me')
        .set('Cookie', cookie)
        .expect(401);
      expect(created.headers['set-cookie']).toEqual([
        expect.stringContaining(authConfig.cookies.accessName),
        expect.stringContaining(authConfig.cookies.refreshName),
      ]);
      await request(app.getHttpServer())
        .get('/applicants/me')
        .set('Cookie', created.headers['set-cookie'][0].split(';')[0])
        .expect(200);

      const duplicate = await request(app.getHttpServer())
        .post('/applicants')
        .set('Cookie', await onboardingCookie(cvrNumber))
        .send({
          name: 'Test Business Applicant 2',
          type: 'business',
          phoneNumber: '87654321',
          email: `other-${email}`,
          cvrNumber,
          address: {
            street: 'Vestergade',
            houseNumber: '2',
            postalCode: '8000',
            city: 'Aarhus C',
          },
        })
        .expect(202, { status: 'received' });
      expect(duplicate.headers['set-cookie']).toBeUndefined();
      expect(await prisma.applicant.count({ where: { cvrNumber } })).toBe(1);
      expect(
        await prisma.applicant.count({ where: { email: `other-${email}` } }),
      ).toBe(0);
    } finally {
      const savedApplicant = await prisma.applicant.findFirst({
        where: { cvrNumber },
        select: { uuid: true, addressId: true },
      });

      if (savedApplicant) {
        await prisma.auditLog.deleteMany({
          where: { targetApplicantId: savedApplicant.uuid },
        });
        await prisma.applicant.delete({ where: { uuid: savedApplicant.uuid } });
        if (savedApplicant.addressId) {
          await prisma.address.deleteMany({
            where: {
              uuid: savedApplicant.addressId,
              applicants: { none: {} },
              municipality: null,
            },
          });
        }
      }
    }
  });
});
