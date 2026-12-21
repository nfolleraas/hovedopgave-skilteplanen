import { randomBytes, randomUUID } from 'node:crypto';
import { type INestApplication, Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { expect, it, vi } from 'vitest';
import { createApiValidationPipe } from '../../common/api-validation.pipe.js';
import {
  ApplicantType,
  ApplicationType,
  TrafficChange,
} from '../../generated/prisma/client.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { R2Service } from '../r2/r2.service.js';
import { JwtService } from '../security/jwt/jwt.service.js';
import { MunicipalityCaseWorkerRepository } from '../security/municipality/municipality-case-worker.repository.js';
import { SecurityModule } from '../security/security.module.js';
import { CaseWorkersModule } from './case-workers.module.js';
import { CaseWorkersRepository } from './case-workers.repository.js';
import { CaseWorkersService } from './case-workers.service.js';

/**
 * Exercises the caseworker lifecycle against PostgreSQL and cleans up its fixtures.
 * @returns Nothing
 */
async function verifyCaseWorkerLifecycle(): Promise<void> {
  const prisma = new PrismaService();
  const service = new CaseWorkersService(new CaseWorkersRepository(prisma));
  const marker = randomBytes(4).toString('hex');
  const actorEmployeeNumber = `SU${marker}`;
  const input = {
    employeeNumber: `00${marker}`,
    name: 'Anne Müller',
    email: `anne+${marker}@example.test`,
    phoneNumber: '12345678',
    isSuperUser: false,
  };
  let fixture: { id: number; addressId: string } | undefined;

  let applicationFixture:
    | {
        applicantId: string | null;
        applicant: { addressId: string | null } | null;
      }
    | undefined;
  const caseNumber = `CASE-${marker}`;
  let notificationIds: string[] = [];
  let app: INestApplication<App> | undefined;

  try {
    fixture = await prisma.municipality.create({
      data: {
        name: `Caseworker test ${marker}`,
        region: 'Region Syddanmark',
        email: `municipality-${marker}@example.test`,
        phoneNumber: '12345678',
        address: {
          create: {
            street: 'Vestergade',
            houseNumber: '2',
            postalCode: '5000',
            city: 'Odense C',
          },
        },
        caseWorkers: {
          create: {
            employeeNumber: actorEmployeeNumber,
            name: 'Test Superuser',
            email: `superuser-${marker}@example.test`,
            phoneNumber: '12345678',
            isSuperUser: true,
          },
        },
      },
      select: { id: true, addressId: true },
    });

    const module = await Test.createTestingModule({
      imports: [PrismaModule, SecurityModule, CaseWorkersModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(R2Service)
      .useValue({ upload: vi.fn(), delete: vi.fn() })
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    // biome-ignore lint/correctness/useHookAtTopLevel: NestJS configures request validation here.
    app.useGlobalPipes(createApiValidationPipe());
    await app.init();
    const anonymous = request(app.getHttpServer());
    const collectionPath = '/api/case-workers';
    const workerPath = `${collectionPath}/${input.employeeNumber}`;

    await anonymous.get(collectionPath).expect(401);
    await anonymous.get(workerPath).expect(401);
    await anonymous
      .post(collectionPath)
      .set('x-employee-number', actorEmployeeNumber)
      .send(input)
      .expect(401);
    await anonymous.patch(workerPath).send(input).expect(401);
    await anonymous.delete(workerPath).expect(401);
    const jwt = app.get(JwtService);
    const client = request
      .agent(app.getHttpServer())
      .set(
        'Cookie',
        `sk_access=${jwt.createAccessToken({ actor: 'CASE_WORKER', subject: actorEmployeeNumber })}`,
      );

    const invalidCreate = await client
      .post(collectionPath)
      .send({ ...input, employeeNumber: 123, password: false })
      .expect(400);
    expect(invalidCreate.body.fields).toEqual(
      expect.arrayContaining(['employeeNumber', 'password']),
    );

    const { body: created } = await client
      .post(collectionPath)
      .send(input)
      .expect(201);

    expect(created).toEqual({
      employeeNumber: input.employeeNumber,
      name: input.name,
      email: input.email,
      phoneNumber: input.phoneNumber,
      municipalityId: fixture.id,
      isSuperUser: false,
    });

    const invalidUpdate = await client
      .patch(workerPath)
      .send({
        name: 123,
        email: false,
        phoneNumber: 12345678,
        isSuperUser: 'true',
      })
      .expect(400);
    expect(invalidUpdate.body.fields).toEqual(
      expect.arrayContaining(['name', 'email', 'phoneNumber', 'isSuperUser']),
    );

    const { body: listed } = await client.get(collectionPath).expect(200);
    expect(listed).toEqual([
      created,
      {
        employeeNumber: actorEmployeeNumber,
        name: 'Test Superuser',
        email: `superuser-${marker}@example.test`,
        phoneNumber: '12345678',
        municipalityId: fixture.id,
        isSuperUser: true,
      },
    ]);
    const { body: details } = await client.get(workerPath).expect(200);
    expect(details).toEqual(created);
    const worker = request
      .agent(app.getHttpServer())
      .set(
        'Cookie',
        `sk_access=${jwt.createAccessToken({ actor: 'CASE_WORKER', subject: input.employeeNumber })}`,
      );
    await worker.get(collectionPath).expect(403);
    await worker.get(workerPath).expect(403);
    await worker.delete(workerPath).expect(403);
    await worker.get('/api/case-workers/me').expect(200);

    const saved = await prisma.caseWorker.findUniqueOrThrow({
      where: { employeeNumber: input.employeeNumber },
    });
    expect(saved).toMatchObject(created);
    const identity = {
      issuer: `https://example.test/realms/${marker}`,
      subject: randomUUID(),
      municipalityClaim: String(fixture.id),
      roles: ['caseworker'],
      name: 'New Directory Name',
      email: `directory-${marker}@example.test`,
    };
    const provider = await prisma.municipalityAuthProvider.create({
      data: {
        provider: 'KEYCLOAK',
        municipalityId: fixture.id,
        issuer: identity.issuer,
        municipalityClaim: identity.municipalityClaim,
        caseWorkerIdentities: {
          create: {
            employeeNumber: input.employeeNumber,
            subject: identity.subject,
          },
        },
      },
    });
    const accounts = new MunicipalityCaseWorkerRepository(prisma);
    expect(
      await accounts.syncProfile(saved, { ...identity, subject: randomUUID() }),
    ).toBe(false);
    expect(
      await accounts.syncProfile(saved, {
        ...identity,
        email: `superuser-${marker}@example.test`,
      }),
    ).toBe(false);
    await worker.get('/api/case-workers/me').expect(200, created);
    expect(await accounts.syncProfile(saved, identity)).toBe(true);
    const synced = { ...created, name: identity.name, email: identity.email };
    await worker.get('/api/case-workers/me').expect(200, synced);
    const directory = await client.get(collectionPath).expect(200);
    expect(directory.body).toContainEqual({ ...synced, identityManaged: true });
    const local = { phoneNumber: input.phoneNumber, isSuperUser: false };
    await client
      .patch(workerPath)
      .send({ ...local, name: input.name })
      .expect(403);
    await client
      .patch(workerPath)
      .send({ ...local, email: input.email })
      .expect(403);
    await client
      .patch(workerPath)
      .send(local)
      .expect(200, { ...synced, identityManaged: true });
    expect(
      await accounts.syncProfile(saved, {
        ...identity,
        name: input.name,
        email: input.email,
      }),
    ).toBe(true);
    await prisma.municipalityAuthProvider.delete({
      where: { uuid: provider.uuid },
    });

    await expect(
      service.create(actorEmployeeNumber, {
        ...input,
        email: `other-${marker}@example.test`,
      }),
    ).rejects.toMatchObject({
      status: 409,
      message: 'Employee number already exists',
    });
    await expect(
      service.create(actorEmployeeNumber, {
        ...input,
        employeeNumber: `01${marker}`,
        email: input.email.toUpperCase(),
      }),
    ).rejects.toMatchObject({
      status: 409,
      message:
        'A caseworker with this email already exists in this municipality',
    });
    expect(
      await prisma.caseWorker.count({
        where: { municipalityId: fixture.id },
      }),
    ).toBe(2);

    const rejectedEmployeeNumber = `02${marker}`;
    const repository = new CaseWorkersRepository(prisma);
    await expect(
      repository.create(
        { employeeNumber: input.employeeNumber },
        {
          employeeNumber: rejectedEmployeeNumber,
          name: input.name,
          email: `rejected-${marker}@example.test`,
          phoneNumber: input.phoneNumber,
          isSuperUser: false,
          municipalityId: fixture.id,
        },
      ),
    ).resolves.toEqual({ conflict: 'forbidden' });
    expect(
      await prisma.caseWorker.count({
        where: { employeeNumber: rejectedEmployeeNumber },
      }),
    ).toBe(0);
    expect(
      await prisma.auditLog.count({
        where: { targetEmployeeNumber: rejectedEmployeeNumber },
      }),
    ).toBe(0);

    const update = {
      name: 'Anne Marie Müller',
      email: `updated+${marker}@example.test`,
      phoneNumber: '87654321',
      isSuperUser: true,
    };
    await expect(
      service.update(actorEmployeeNumber, input.employeeNumber, {
        ...update,
        email: `superuser-${marker}@example.test`,
      }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      service.update(input.employeeNumber, actorEmployeeNumber, update),
    ).rejects.toMatchObject({ status: 403 });

    const actorPath = `${collectionPath}/${actorEmployeeNumber}`;
    const actorUpdate = {
      name: 'Updated Superuser',
      email: `superuser-${marker}@example.test`,
      phoneNumber: '87654321',
      isSuperUser: true,
    };
    const { body: updatedActor } = await client
      .patch(actorPath)
      .send(actorUpdate)
      .expect(200);
    expect(updatedActor).toMatchObject(actorUpdate);
    const { body: lastSuperUserError } = await client
      .patch(actorPath)
      .send({ ...actorUpdate, isSuperUser: false })
      .expect(409);
    expect(lastSuperUserError.code).toBe('lastSuperUser');
    expect(lastSuperUserError.message).toBe(
      'The municipality must retain a superuser',
    );

    const audit = vi.spyOn(Logger.prototype, 'log');
    try {
      const { body: updated } = await client
        .patch(workerPath)
        .send(update)
        .expect(200);
      expect(updated).toMatchObject({
        ...update,
        employeeNumber: input.employeeNumber,
        municipalityId: fixture.id,
      });
      expect(audit).toHaveBeenCalledWith({
        action: 'caseWorker.updated',
        actorEmployeeNumber,
        employeeNumber: input.employeeNumber,
        timestamp: expect.any(String),
      });

      const secondUpdate = { ...update, isSuperUser: false };
      await service.update(
        actorEmployeeNumber,
        input.employeeNumber,
        secondUpdate,
      );
      await service.update(
        actorEmployeeNumber,
        input.employeeNumber,
        secondUpdate,
      );
      expect(audit).toHaveBeenCalledTimes(2);
      expect(
        await prisma.notification.count({
          where: { caseWorkerId: input.employeeNumber },
        }),
      ).toBe(2);
      expect(
        await prisma.caseWorker.findUniqueOrThrow({
          where: { employeeNumber: input.employeeNumber },
        }),
      ).toMatchObject(secondUpdate);
    } finally {
      audit.mockRestore();
    }

    applicationFixture = await prisma.application.create({
      data: {
        caseNumber,
        title: 'Caseworker deletion test',
        applicantReference: marker,
        type: ApplicationType.RoadUsePermit,
        trafficChanges: [TrafficChange.SpeedLimitWorkZone],
        caseWorker: { connect: { employeeNumber: input.employeeNumber } },
        applicant: {
          create: {
            name: 'Test Applicant',
            type: ApplicantType.Private,
            mitIdKey: randomUUID(),
            phoneNumber: '12345678',
            email: `applicant-${marker}@example.test`,
            address: {
              create: {
                street: 'Vestergade',
                houseNumber: '4',
                postalCode: '5000',
                city: 'Odense C',
              },
            },
          },
        },
        feedbacks: {
          create: {
            category: 'Test',
            message: 'Feedback survives caseworker deletion',
            caseWorker: { connect: { employeeNumber: input.employeeNumber } },
          },
        },
      },
      select: { applicantId: true, applicant: { select: { addressId: true } } },
    });
    notificationIds = (
      await prisma.notification.findMany({
        where: { caseWorkerId: input.employeeNumber },
        select: { uuid: true },
      })
    ).map(
      /**
       * Extracts the notification identifiers for test cleanup.
       * @param options - The notification record
       * @returns The notification identifier
       */
      ({ uuid }) => uuid,
    );

    await expect(
      service.delete(input.employeeNumber, actorEmployeeNumber),
    ).rejects.toMatchObject({ status: 403 });
    const deletionAudit = vi.spyOn(Logger.prototype, 'log');
    try {
      await client.delete(workerPath).expect(204);
      await client.get(workerPath).expect(404);
      expect(deletionAudit).toHaveBeenCalledWith({
        action: 'caseWorker.deleted',
        actorEmployeeNumber,
        employeeNumber: input.employeeNumber,
        releasedCases: 1,
        timestamp: expect.any(String),
      });
    } finally {
      deletionAudit.mockRestore();
    }
    expect(
      await prisma.caseWorker.findUnique({
        where: { employeeNumber: input.employeeNumber },
      }),
    ).toBeNull();
    expect(
      await prisma.application.findMany({
        where: { municipalityId: fixture.id, caseWorkerId: null },
        select: {
          caseNumber: true,
          feedbacks: { select: { caseWorkerId: true, message: true } },
        },
      }),
    ).toEqual([
      {
        caseNumber,
        feedbacks: [
          {
            caseWorkerId: null,
            message: 'Feedback survives caseworker deletion',
          },
        ],
      },
    ]);
    await expect(
      service.delete(actorEmployeeNumber, input.employeeNumber),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      service.delete(actorEmployeeNumber, actorEmployeeNumber),
    ).rejects.toMatchObject({ status: 403 });
    expect(
      await prisma.caseWorker.count({ where: { municipalityId: fixture.id } }),
    ).toBe(1);

    const auditEntries = await prisma.auditLog.findMany({
      where: {
        actorEmployeeNumber,
        targetEmployeeNumber: input.employeeNumber,
      },
      select: { action: true, details: true },
    });
    expect(auditEntries).toHaveLength(4);
    expect(auditEntries).toEqual(
      expect.arrayContaining([
        {
          action: 'caseWorker.created',
          details: { municipalityId: fixture.id },
        },
        { action: 'caseWorker.updated', details: update },
        {
          action: 'caseWorker.updated',
          details: { ...update, isSuperUser: false },
        },
        {
          action: 'caseWorker.deleted',
          details: { releasedCases: 1, municipalityId: fixture.id },
        },
      ]),
    );
  } finally {
    try {
      await prisma.auditLog.deleteMany({
        where: {
          actorEmployeeNumber,
          targetEmployeeNumber: {
            in: [actorEmployeeNumber, input.employeeNumber],
          },
        },
      });
      if (applicationFixture) {
        const { applicantId, applicant } = applicationFixture;
        await prisma.$transaction(
          /**
           * Removes the test application and its dependent fixtures together.
           * @param tx - The active database transaction
           * @returns Nothing
           */
          async (tx) => {
            await tx.feedback.deleteMany({
              where: { applicationId: caseNumber },
            });
            await tx.application.delete({ where: { caseNumber } });
            if (applicantId) {
              await tx.applicant.delete({ where: { uuid: applicantId } });
            }
            if (applicant?.addressId) {
              await tx.address.delete({ where: { uuid: applicant.addressId } });
            }
          },
        );
      }
      if (fixture) {
        await prisma.$transaction([
          prisma.notification.deleteMany({
            where: {
              OR: [
                { caseWorker: { municipalityId: fixture.id } },
                { uuid: { in: notificationIds } },
              ],
            },
          }),
          prisma.caseWorker.deleteMany({
            where: { municipalityId: fixture.id },
          }),
          prisma.municipality.delete({ where: { id: fixture.id } }),
          prisma.address.delete({ where: { uuid: fixture.addressId } }),
        ]);
      }
    } finally {
      if (app) {
        await app.close();
      } else {
        await prisma.$disconnect();
      }
    }
  }
}

it(
  'creates, updates, and deletes a caseworker in the superuser’s municipality',
  verifyCaseWorkerLifecycle,
);
