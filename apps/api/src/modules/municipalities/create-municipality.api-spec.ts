import { randomInt, randomUUID } from 'node:crypto';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PrismaModule } from '../prisma/prisma.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { MunicipalitiesModule } from './municipalities.module.js';

describe('Municipality creation API' /**
 * Groups the HTTP tests for municipality creation.
 * @returns Nothing
 */, () => {
  let app: INestApplication<App> | undefined;
  let prisma: PrismaService | undefined;
  const marker = randomUUID();
  const nameSuffix = marker.replaceAll('-', '').replace(
    /\d/g /**
     * Converts a digit to a letter for the municipality name.
     * @param digit - The digit in the random marker
     * @returns The corresponding letter
     */,
    (digit) => 'ghijklmnop'.charAt(Number(digit)),
  );
  const initial = {
    name: `Testkommune ${nameSuffix}`,
    region: 'Region Syddanmark',
    email: `initial-${marker}@example.test`,
    phoneNumber: '12345678',
    address: {
      street: `Testvej ${nameSuffix}`,
      houseNumber: '2',
      postalCode: '5000',
      city: 'Odense C',
    },
  };

  const other = {
    ...initial,
    name: `${initial.name} other`,
    email: `other-${marker}@example.test`,
    phoneNumber: String(randomInt(10_000_000, 100_000_000)),
  };

  const firstSuperUserNumber = randomUUID().replaceAll('-', '').slice(0, 10);
  const secondSuperUserNumber = randomUUID().replaceAll('-', '').slice(0, 10);

  beforeAll(
    /**
     * Starts the municipality API test module.
     * @returns A promise that resolves when the API starts
     */
    async () => {
      const moduleRef = await Test.createTestingModule({
        imports: [PrismaModule, MunicipalitiesModule],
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
      prisma = app.get(PrismaService);
      await app.init();
    },
  );

  afterAll(
    /**
     * Removes the test records and closes the application.
     * @returns A promise that resolves after cleanup
     */
    async () => {
      try {
        if (prisma) {
          await prisma.$transaction(
            /**
             * Deletes fixture municipalities and their addresses together.
             * @param tx - The cleanup transaction
             * @returns A promise that resolves after deletion
             */
            async (tx) => {
              const fixtures = await tx.municipality.findMany({
                where: {
                  name: {
                    in: [
                      initial.name,
                      `${initial.name} changed`,
                      other.name,
                      `${initial.name} concurrent`,
                      `${initial.name.toUpperCase()} Kommune`,
                    ],
                  },
                },
                select: { id: true, addressId: true },
              });
              await tx.auditLog.deleteMany({
                where: {
                  targetEmployeeNumber: {
                    in: [firstSuperUserNumber, secondSuperUserNumber],
                  },
                },
              });
              await tx.caseWorker.deleteMany({
                where: {
                  employeeNumber: {
                    in: [firstSuperUserNumber, secondSuperUserNumber],
                  },
                },
              });
              await tx.municipality.deleteMany({
                where: {
                  id: {
                    in: fixtures.map(
                      /**
                       * Reads the fixture municipality identifier.
                       * @param options - The fixture municipality
                       * @returns The municipality identifier
                       */
                      ({ id }) => id,
                    ),
                  },
                },
              });
              await tx.address.deleteMany({
                where: {
                  uuid: {
                    in: fixtures.map(
                      /**
                       * Reads the fixture address identifier.
                       * @param options - The fixture municipality
                       * @returns The address identifier
                       */
                      ({ addressId }) => addressId,
                    ),
                  },
                },
              });
            },
          );
        }
      } finally {
        await app?.close();
      }
    },
  );

  it('validates creation and prevents duplicate municipalities' /**
   * Checks validation and duplicate handling through the creation endpoint.
   * @returns A promise that resolves after the assertions
   */, async () => {
    if (!app) throw new Error('The test application did not start');
    const client = request(app.getHttpServer());
    await client
      .post('/api/municipalities')
      .send({ ...initial, name: 'Odense Kommune 😊' })
      .expect(400)
      .expect(
        /**
         * Checks the error for an invalid municipality name.
         * @param options - The API response
         * @returns The assertion result
         */
        ({ body }) => expect(body).toMatchObject({ code: 'invalidName' }),
      );
    const invalidRegion = await client
      .post('/api/municipalities')
      .send({ ...initial, region: 'Ukendt region' })
      .expect(400);
    expect(invalidRegion.body).toMatchObject({ code: 'invalidRegion' });

    const responses = await Promise.all([
      client.post('/api/municipalities').send(initial),
      client.post('/api/municipalities').send(initial),
    ]);
    expect(
      responses
        .map(
          /**
           * Reads the HTTP status for comparison.
           * @param options - The API response
           * @returns The HTTP status
           */
          ({ status }) => status,
        )
        .sort(),
    ).toEqual([201, 409]);
    const created = responses.find(
      /**
       * Identifies the successful creation response.
       * @param options - The API response
       * @returns Whether the municipality was created
       */
      ({ status }) => status === 201,
    );
    if (!created)
      throw new Error('Expected the first municipality to be saved');
    expect(
      responses.find(
        /**
         * Identifies the duplicate conflict response.
         * @param options - The API response
         * @returns Whether the response is a conflict
         */
        ({ status }) => status === 409,
      )?.body,
    ).toMatchObject({
      code: 'nameInUse',
    });
    await client
      .post('/api/municipalities')
      .send({ ...initial, name: `${initial.name.toUpperCase()} Kommune` })
      .expect(409);
    expect(created.body).toMatchObject(initial);
    await client
      .post('/api/municipalities')
      .send({ ...other, email: initial.email.toUpperCase() })
      .expect(409)
      .expect(
        /**
         * Checks the error for an email already in use.
         * @param options - The API response
         * @returns The assertion result
         */
        ({ body }) => expect(body).toMatchObject({ code: 'emailInUse' }),
      );
    const duplicateAddress = await client
      .post('/api/municipalities')
      .send({
        ...other,
        address: {
          ...initial.address,
          street: initial.address.street.toUpperCase(),
        },
      })
      .expect(409);
    expect(duplicateAddress.body).toMatchObject({ code: 'addressInUse' });
    const path = `/api/municipalities/${created.body.id}/first-superuser`;
    const superUser = {
      employeeNumber: firstSuperUserNumber,
      name: 'Test Superbruger',
      phoneNumber: '12345678',
      email: `superuser-${firstSuperUserNumber}@example.test`,
      isSuperUser: false,
    };

    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('ENABLE_LOCAL_FIRST_SUPERUSER', 'false');
    try {
      await client.post(path).send(superUser).expect(404);
      const eligiblePath = '/api/municipalities/first-superuser/municipalities';
      const localHeaders = {
        Host: 'localhost:5173',
        'Sec-Fetch-Site': 'same-origin',
      };
      await client.get(eligiblePath).set(localHeaders).expect(404);
      vi.stubEnv('ENABLE_LOCAL_FIRST_SUPERUSER', 'true');
      await client.post(path).send(superUser).expect(404);
      const eligibleBefore = await client
        .get(eligiblePath)
        .set(localHeaders)
        .expect(200);
      expect(eligibleBefore.body).toContainEqual({
        id: created.body.id,
        name: initial.name,
      });
      const results = await Promise.all([
        client
          .post(path)
          .set('Host', 'localhost:5173')
          .set('Origin', 'http://localhost:5173')
          .set('Sec-Fetch-Site', 'same-origin')
          .send(superUser),
        client
          .post(path)
          .set('Host', 'localhost:5173')
          .set('Origin', 'http://localhost:5173')
          .set('Sec-Fetch-Site', 'same-origin')
          .send({
            ...superUser,
            employeeNumber: secondSuperUserNumber,
            email: `superuser-${secondSuperUserNumber}@example.test`,
          }),
      ]);
      const [first, second] =
        results[0].status === 201 ? results : [results[1], results[0]];
      expect(first.status).toBe(201);
      expect(first.body).toMatchObject({
        municipalityId: created.body.id,
        isSuperUser: true,
      });
      expect(first.body).not.toHaveProperty('passwordHash');
      if (!prisma) throw new Error('The Prisma test fixture did not start');
      const saved = await prisma.caseWorker.findMany({
        where: { municipalityId: created.body.id, isSuperUser: true },
        select: { employeeNumber: true, passwordHash: true },
      });
      expect(saved).toEqual([
        {
          employeeNumber: first.body.employeeNumber,
          passwordHash: 'unprovisioned',
        },
      ]);
      expect(second.status).toBe(409);
      expect(second.body).toMatchObject({ code: 'superUserExists' });
      const eligibleAfter = await client
        .get(eligiblePath)
        .set(localHeaders)
        .expect(200);
      expect(eligibleAfter.body).not.toContainEqual({
        id: created.body.id,
        name: initial.name,
      });
      const publicList = await client.get('/api/municipalities').expect(200);
      expect(publicList.body).toContainEqual({
        id: created.body.id,
        name: initial.name,
      });
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
