import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NextFunction, Request, Response } from 'express';
import request from 'supertest';
import { createApiValidationPipe } from '../../common/api-validation.pipe.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AdministratorsController } from './administrators.controller.js';
import { AdministratorsRepository } from './administrators.repository.js';
import { AdministratorsService } from './administrators.service.js';
import { localAdministratorId } from './local-administrator.js';

describe('Administrator creation over HTTP' /**
 * Covers validation, administrator access and transactional audit logging.
 * @returns Nothing
 */, () => {
  const actor = { uuid: 'existing-administrator' };
  const created = { uuid: 'new-administrator' };
  const payload = { name: 'Søren Jensen', email: 'SOEREN@EXAMPLE.TEST' };
  const transaction = {
    administrator: {
      findUnique: vi.fn(),
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue(created),
    },
    auditLog: { create: vi.fn() },
  };
  const prisma = {
    $transaction: vi.fn(
      /**
       * Runs the repository operation against a test transaction.
       * @param operation - The repository transaction callback
       * @returns The result of the transaction callback
       */
      (operation: (tx: Prisma.TransactionClient) => Promise<unknown>) =>
        operation(transaction as unknown as Prisma.TransactionClient),
    ),
  };
  let app: INestApplication;
  let authenticatedAdministratorId: string | undefined;

  beforeAll(
    /**
     * Starts the real Nest module with a simulated verified identity.
     * @returns A promise that resolves when the test app starts
     */
    async () => {
      const module = await Test.createTestingModule({
        controllers: [AdministratorsController],
        providers: [
          AdministratorsService,
          AdministratorsRepository,
          { provide: PrismaService, useValue: prisma },
        ],
      }).compile();
      app = module.createNestApplication();
      app.setGlobalPrefix('api');
      app.useGlobalPipes(createApiValidationPipe());
      app.use(
        /**
         * Supplies the test-controlled server identity.
         * @param request - The incoming HTTP request
         * @param response - The response carrying the verified identity
         * @param next - The next middleware
         * @returns Nothing
         */
        (_request: Request, response: Response, next: NextFunction) => {
          response.locals.authenticatedAdministratorId =
            authenticatedAdministratorId;
          next();
        },
      );
      await app.init();
    },
  );

  beforeEach(
    /**
     * Restores the default authorized test context.
     * @returns Nothing
     */
    () => {
      vi.clearAllMocks();
      authenticatedAdministratorId = actor.uuid;
      transaction.administrator.findUnique.mockResolvedValue(actor);
    },
  );

  afterAll(
    /**
     * Closes the Nest application.
     * @returns A promise that resolves when the app closes
     */
    async () => app.close(),
  );

  it.each([
    { name: 'Søren 1' },
    { email: 'invalid' },
    { password: 'unexpected-field' },
  ])(
    'rejects invalid input %j before persistence',
    /**
     * Checks that malformed and unexpected fields are rejected.
     * @param fields - The invalid request fields
     * @returns A promise that resolves after the assertions
     */
    async (fields) => {
      await request(app.getHttpServer())
        .post('/api/administrators')
        .send({ ...payload, ...fields })
        .expect(400);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    },
  );

  it('rejects unauthenticated requests before persistence' /**
   * Checks that a caller cannot supply their own administrator identity.
   * @returns A promise that resolves after the assertions
   */, async () => {
    authenticatedAdministratorId = undefined;
    await request(app.getHttpServer())
      .post('/api/administrators')
      .set('x-administrator-id', actor.uuid)
      .send(payload)
      .expect(401);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  /**
   * Verifies local development access and its production and forwarding checks.
   * @returns A promise that resolves after verifying the HTTP responses
   */
  async function checksLocalDevelopmentAccess(): Promise<void> {
    authenticatedAdministratorId = undefined;
    const origin = 'http://127.0.0.1:5173';

    /**
     * Sends a request resembling one from the local development browser.
     * @returns The request ready to send
     */
    function localRequest(): request.Test {
      return request(app.getHttpServer())
        .post('/api/administrators')
        .set('Host', '127.0.0.1:5173')
        .set('Origin', origin)
        .set('Sec-Fetch-Site', 'same-origin')
        .send(payload);
    }

    try {
      vi.stubEnv('NODE_ENV', 'development');
      vi.stubEnv('ENABLE_LOCAL_ADMIN_CREATION', 'false');
      await localRequest().expect(401);

      vi.stubEnv('ENABLE_LOCAL_ADMIN_CREATION', 'true');
      await localRequest().set('X-Forwarded-Host', 'example.test').expect(401);
      vi.stubEnv('NODE_ENV', 'production');
      await localRequest().expect(401);
      expect(prisma.$transaction).not.toHaveBeenCalled();

      vi.stubEnv('NODE_ENV', 'development');
      transaction.administrator.findUnique.mockResolvedValueOnce({
        uuid: localAdministratorId,
      });
      await localRequest().expect(201, created);
      expect(transaction.administrator.findUnique).toHaveBeenCalledWith({
        where: { uuid: localAdministratorId },
        select: { uuid: true },
      });
    } finally {
      vi.unstubAllEnvs();
    }
  }

  it(
    'only enables local administrator creation explicitly in development',
    checksLocalDevelopmentAccess,
  );

  /**
   * Verifies that a retried transaction reports a duplicate as a conflict.
   * @returns A promise that resolves after verifying no second write was attempted
   */
  async function retriesSerializationConflict(): Promise<void> {
    prisma.$transaction.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('Serialization conflict', {
        code: 'P2034',
        clientVersion: 'test',
      }),
    );
    transaction.administrator.findFirst.mockResolvedValueOnce(created);

    await request(app.getHttpServer())
      .post('/api/administrators')
      .send(payload)
      .expect(409);
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
    expect(transaction.administrator.create).not.toHaveBeenCalled();
    expect(transaction.auditLog.create).not.toHaveBeenCalled();
  }

  it(
    'retries a serialization conflict and rejects the duplicate',
    retriesSerializationConflict,
  );

  it('saves the account and its audit entry in the same transaction' /**
   * Checks the persisted data, audit attribution and public response.
   * @returns A promise that resolves after the assertions
   */, async () => {
    await request(app.getHttpServer())
      .post('/api/administrators')
      .send(payload)
      .expect(201, created);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(transaction.administrator.findUnique).toHaveBeenCalledWith({
      where: { uuid: actor.uuid },
      select: { uuid: true },
    });
    expect(transaction.administrator.create).toHaveBeenCalledWith({
      data: {
        name: payload.name,
        email: payload.email.toLowerCase(),
        passwordHash: 'unprovisioned',
      },
      select: { uuid: true },
    });
    expect(transaction.auditLog.create).toHaveBeenCalledWith({
      data: {
        action: 'administrator.created',
        details: {
          actorAdministratorId: actor.uuid,
          targetAdministratorId: created.uuid,
          name: payload.name,
          email: payload.email.toLowerCase(),
        },
      },
    });
  });
});
