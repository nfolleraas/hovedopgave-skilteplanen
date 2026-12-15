import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApiValidationPipe } from '../../common/api-validation.pipe.js';
import { authConfig } from '../../config/auth.config.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { JwtService } from '../security/jwt/jwt.service.js';
import { SecurityModule } from '../security/security.module.js';
import { AdministratorsModule } from './administrators.module.js';

/**
 * Verifies administrator creation and rollback against PostgreSQL.
 * @returns Nothing
 */
function administratorPersistenceSuite(): void {
  const marker = randomUUID();
  const actor = { uuid: marker, email: `actor-${marker}@example.test` };
  const successEmail = `success-${marker}@example.test`;
  const failureEmail = `failure-${marker}@example.test`;
  const duplicateEmail = `duplicate-${marker}@example.test`;
  let cookie: string;
  let app: INestApplication | undefined;
  let prisma: PrismaService | undefined;

  /**
   * Starts the test API with a real database and an administrator session.
   * @returns A promise that resolves when the test fixtures are ready
   */
  async function setup(): Promise<void> {
    prisma = new PrismaService();
    const client = prisma.$extends({
      query: {
        auditLog: {
          /**
           * Simulates an audit write failure for the rollback fixture.
           * @param options - The audit write and its original query
           * @returns The persisted audit entry
           */
          create({ args, query }) {
            const details = args.data.details;
            if (
              typeof details === 'object' &&
              details !== null &&
              'email' in details &&
              details.email === failureEmail
            ) {
              throw new Error('Simulated audit write failure');
            }
            return query(args);
          },
        },
      },
    });
    const moduleRef = await Test.createTestingModule({
      imports: [PrismaModule, SecurityModule, AdministratorsModule],
    })
      .overrideProvider(PrismaService)
      .useValue(client)
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    // biome-ignore lint/correctness/useHookAtTopLevel: NestJS configuration method.
    app.useGlobalPipes(createApiValidationPipe());
    const token = moduleRef.get(JwtService).createAccessToken({
      actor: 'ADMINISTRATOR',
      subject: actor.uuid,
    });
    cookie = `${authConfig.cookies.accessName}=${token}`;
    await app.init();
    await prisma.administrator.create({
      data: {
        ...actor,
        name: 'Test Administrator',
        passwordHash: 'unprovisioned',
      },
    });
  }

  /**
   * Removes records belonging to this test run and closes its connections.
   * @returns A promise that resolves after cleanup
   */
  async function cleanup(): Promise<void> {
    try {
      if (prisma) {
        await prisma.auditLog.deleteMany({
          where: {
            action: 'administrator.created',
            details: { path: ['actorAdministratorId'], equals: actor.uuid },
          },
        });
        await prisma.administrator.deleteMany({
          where: {
            email: {
              in: [actor.email, successEmail, failureEmail, duplicateEmail],
            },
          },
        });
      }
    } finally {
      await app?.close();
      await prisma?.$disconnect();
    }
  }

  /**
   * Verifies that same-origin requests cannot supply their own administrator identity.
   * @returns A promise that resolves after the unauthenticated request is rejected.
   */
  async function rejectsMissingSession(): Promise<void> {
    if (!app) throw new Error('Test application is unavailable');
    await request(app.getHttpServer())
      .post('/api/administrators')
      .set('Host', '127.0.0.1:5173')
      .set('Origin', 'http://127.0.0.1:5173')
      .set('Sec-Fetch-Site', 'same-origin')
      .set('x-administrator-id', actor.uuid)
      .send({ name: 'Søren Jensen', email: successEmail })
      .expect(401);
  }

  it(
    'requires an administrator session even on localhost',
    rejectsMissingSession,
  );

  /**
   * Checks that an HTTP save persists the administrator and audit entry.
   * @returns A promise that resolves after the persisted records are verified
   */
  async function savesAdministratorAndAuditEntry(): Promise<void> {
    if (!app || !prisma) throw new Error('Test application is unavailable');
    const { body } = await request(app.getHttpServer())
      .post('/api/administrators')
      .set('Cookie', cookie)
      .send({ name: 'Søren Jensen', email: successEmail })
      .expect(201);

    const saved = await prisma.administrator.findFirstOrThrow({
      where: { email: successEmail },
    });
    expect(body).toEqual({ uuid: saved.uuid });
    expect(saved.name).toBe('Søren Jensen');
    const audit = await prisma.auditLog.findFirstOrThrow({
      where: {
        action: 'administrator.created',
        details: { path: ['targetAdministratorId'], equals: saved.uuid },
      },
    });
    expect(audit.createdAt).toBeInstanceOf(Date);
    expect(audit.details).toMatchObject({
      actorAdministratorId: actor.uuid,
      name: saved.name,
      email: successEmail,
    });
  }

  /**
   * Checks that a failed audit write rolls back the administrator insert.
   * @returns A promise that resolves after verifying neither record exists
   */
  async function rollsBackFailedCreation(): Promise<void> {
    if (!app || !prisma) throw new Error('Test application is unavailable');
    await request(app.getHttpServer())
      .post('/api/administrators')
      .set('Cookie', cookie)
      .send({ name: 'Søren Jensen', email: failureEmail })
      .expect(500);

    expect(
      await prisma.administrator.count({ where: { email: failureEmail } }),
    ).toBe(0);
    expect(
      await prisma.auditLog.count({
        where: {
          action: 'administrator.created',
          details: { path: ['email'], equals: failureEmail },
        },
      }),
    ).toBe(0);
  }

  /**
   * Checks that equivalent e-mails produce only one account and audit entry.
   * @returns A promise that resolves after verifying the responses and records
   */
  async function rejectsDuplicate(): Promise<void> {
    if (!app || !prisma) throw new Error('Test application is unavailable');
    const server = app.getHttpServer();
    await request(server)
      .post('/api/administrators')
      .set('Cookie', cookie)
      .send({ name: 'Søren Jensen', email: duplicateEmail })
      .expect(201);
    await request(server)
      .post('/api/administrators')
      .set('Cookie', cookie)
      .send({ name: 'Søren Jensen', email: duplicateEmail.toUpperCase() })
      .expect(409);
    expect(
      await prisma.administrator.count({ where: { email: duplicateEmail } }),
    ).toBe(1);
    expect(
      await prisma.auditLog.count({
        where: {
          action: 'administrator.created',
          details: { path: ['email'], equals: duplicateEmail },
        },
      }),
    ).toBe(1);
  }

  it('rejects duplicate e-mails regardless of case', rejectsDuplicate);
  beforeAll(setup);
  afterAll(cleanup);
  it(
    'persists the administrator and audit entry',
    savesAdministratorAndAuditEntry,
  );
  it('rolls back creation when the audit write fails', rollsBackFailedCreation);
}

describe('Administrator persistence API', administratorPersistenceSuite);
