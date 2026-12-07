import { randomInt, randomUUID } from 'node:crypto';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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
      street: 'Vestergade',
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
  });
});
