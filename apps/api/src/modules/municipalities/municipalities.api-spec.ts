import { randomInt, randomUUID } from 'node:crypto';
import { ForbiddenException, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApiValidationPipe } from '../../common/api-validation.pipe.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { JwtService } from '../security/jwt/jwt.service.js';
import { SecurityModule } from '../security/security.module.js';
import { MunicipalitiesModule } from './municipalities.module.js';
import { MunicipalitiesRepository } from './municipalities.repository.js';

/**
 * Groups the municipality HTTP integration tests.
 * @returns Nothing
 */
function describeMunicipalitiesApi(): void {
  let app: INestApplication<App> | undefined;
  let prisma: PrismaService | undefined;
  const marker = randomUUID();
  const actorEmployeeNumber = randomUUID().replaceAll('-', '').slice(0, 10);
  const nameSuffix = marker.replaceAll('-', '').replace(
    /\d/g,
    /**
     * Replaces a digit with a letter for the municipality name suffix.
     * @param digit - The digit to replace
     * @returns The corresponding suffix letter
     */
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
    address: { ...initial.address, houseNumber: '8' },
  };

  /**
   * Starts the API with the same request validation used at runtime.
   * @returns Nothing
   */
  async function startTestApplication(): Promise<void> {
    const moduleRef = await Test.createTestingModule({
      imports: [PrismaModule, SecurityModule, MunicipalitiesModule],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    // biome-ignore lint/correctness/useHookAtTopLevel: NestJS configures HTTP validation.
    app.useGlobalPipes(createApiValidationPipe());
    prisma = app.get(PrismaService);
    await app.init();
  }

  beforeAll(startTestApplication);

  /**
   * Removes the test fixtures and closes the API.
   * @returns Nothing
   */
  async function cleanUpTestApplication(): Promise<void> {
    try {
      if (prisma) {
        await prisma.$transaction(
          /**
           * Removes the municipality and address fixtures in one transaction.
           * @param tx - The transaction client
           * @returns A promise that resolves when the operation completes
           */
          async (tx) => {
            const fixtures = await tx.municipality.findMany({
              where: {
                name: {
                  in: [initial.name, `${initial.name} changed`, other.name],
                },
              },
              select: { id: true, addressId: true },
            });
            await tx.caseWorker.deleteMany({
              where: { employeeNumber: actorEmployeeNumber },
            });
            await tx.municipality.deleteMany({
              where: {
                id: {
                  in: fixtures.map(
                    /**
                     * Extracts the municipality identifier for fixture cleanup.
                     * @param options - The municipality fixture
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
                     * Extracts the address identifier for fixture cleanup.
                     * @param options - The municipality fixture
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
  }

  afterAll(cleanUpTestApplication);

  /**
   * Verifies municipality update validation and municipal access restrictions.
   * @returns Nothing
   */
  async function verifyMunicipalityAccess(): Promise<void> {
    if (!app || !prisma) throw new Error('The test application did not start');
    const client = request.agent(app.getHttpServer());
    const created = await prisma.municipality.create({
      data: { ...initial, address: { create: initial.address } },
    });

    await prisma.caseWorker.create({
      data: {
        employeeNumber: actorEmployeeNumber,
        name: 'Test Superuser',
        email: `superuser-${marker}@example.test`,
        phoneNumber: '12345678',
        isSuperUser: true,
        municipalityId: created.id,
      },
    });
    const path = `/api/municipalities/${created.id}`;
    await client.get(path).expect(401);
    const token = app.get(JwtService).createAccessToken({
      actor: 'CASE_WORKER',
      subject: actorEmployeeNumber,
    });
    client.set('Cookie', `sk_access=${token}`);
    await client.post('/api/municipalities').send(initial).expect(403);
    await client.post(`${path}/first-superuser`).send({}).expect(403);
    await client.get(`${path}/case-workers`).expect(403);

    const updated = {
      email: `updated-${marker}@example.test`,
      phoneNumber: String(randomInt(10_000_000, 100_000_000)),
      address: { ...initial.address, houseNumber: '4' },
    };

    await client
      .patch(path)
      .send({ name: `${initial.name} changed` })
      .expect(400);
    await client.patch(path).send({ region: 'Region Sjælland' }).expect(400);

    const unchanged = await client.get(path).expect(200);
    expect(unchanged.body).toMatchObject(initial);

    const invalidAddress = await client
      .patch(path)
      .send({
        address: { ...updated.address, extra: true },
        expected: { address: initial.address },
      })
      .expect(400);
    expect(invalidAddress.body.fields).toEqual(['address']);
    expect(invalidAddress.body.message).toContain(
      'address.property extra should not exist',
    );

    const invalidEmail = await client
      .patch(path)
      .send({ email: 'ugyldig-email', expected: { email: initial.email } })
      .expect(400);
    expect(invalidEmail.body).toMatchObject({ code: 'invalidEmail' });

    const invalidPhone = await client
      .patch(path)
      .send({
        phoneNumber: '123',
        expected: { phoneNumber: initial.phoneNumber },
      })
      .expect(400);
    expect(invalidPhone.body).toMatchObject({ code: 'invalidPhoneNumber' });

    for (const payload of [
      { email: updated.email },
      { phoneNumber: updated.phoneNumber },
      { address: updated.address },
      { ...updated, expected: { email: initial.email } },
    ]) {
      const missingExpected = await client
        .patch(path)
        .send(payload)
        .expect(400);
      expect(missingExpected.body).toMatchObject({ code: 'missingExpected' });
    }
    const beforeUpdate = await client.get(path).expect(200);
    expect(beforeUpdate.body).toMatchObject(initial);

    const otherMunicipality = await prisma.municipality.create({
      data: { ...other, address: { create: other.address } },
    });
    const otherPath = `/api/municipalities/${otherMunicipality.id}`;
    await client.get(otherPath).expect(404);
    await client.patch(otherPath).send(updated).expect(404);
    await client
      .patch(path)
      .send({
        email: other.email.toUpperCase(),
        expected: { email: initial.email },
      })
      .expect(409)
      .expect(
        /**
         * Checks the response code for a duplicate email address.
         * @param options - The HTTP response
         * @returns Nothing
         */
        ({ body }) => expect(body).toMatchObject({ code: 'emailInUse' }),
      );
    await client
      .patch(path)
      .send({
        phoneNumber: other.phoneNumber,
        expected: { phoneNumber: initial.phoneNumber },
      })
      .expect(409)
      .expect(
        /**
         * Checks the response code for a duplicate phone number.
         * @param options - The HTTP response
         * @returns Nothing
         */
        ({ body }) => expect(body).toMatchObject({ code: 'phoneNumberInUse' }),
      );
    const duplicateAddress = await client
      .patch(path)
      .send({ address: other.address, expected: { address: initial.address } })
      .expect(409);
    expect(duplicateAddress.body).toMatchObject({ code: 'addressInUse' });
    const addressBeforeUpdate = await client.get(path).expect(200);
    expect(addressBeforeUpdate.body).toMatchObject({
      address: initial.address,
    });

    await client
      .patch(path)
      .send({
        email: updated.email,
        expected: { email: initial.email },
      })
      .expect(200);
    const partial = await client
      .patch(path)
      .send({
        phoneNumber: updated.phoneNumber,
        expected: { phoneNumber: initial.phoneNumber },
      })
      .expect(200);
    expect(partial.body).toMatchObject({
      email: updated.email,
      phoneNumber: updated.phoneNumber,
      address: initial.address,
    });
    const stale = await client
      .patch(path)
      .send({
        email: `stale-${marker}@example.test`,
        phoneNumber: initial.phoneNumber,
        expected: { email: updated.email, phoneNumber: initial.phoneNumber },
      })
      .expect(409);
    expect(stale.body).toMatchObject({ code: 'staleMunicipality' });

    await client
      .patch(path)
      .send({
        address: updated.address,
        expected: { address: initial.address },
      })
      .expect(200);

    const result = await client.get(path).expect(200);
    expect(result.body).toMatchObject({
      ...updated,
      name: initial.name,
      region: initial.region,
      addressId: created.addressId,
    });

    await prisma.caseWorker.update({
      where: { employeeNumber: actorEmployeeNumber },
      data: { isSuperUser: false },
    });
    const repository = new MunicipalitiesRepository(prisma);
    await expect(
      repository.update(
        created.id,
        { email: initial.email },
        actorEmployeeNumber,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(repository.findById(created.id)).resolves.toMatchObject({
      email: updated.email,
    });
  }

  it(
    'allows a superuser to read and update only their own municipality',
    verifyMunicipalityAccess,
  );
}

describe('Municipalities API', describeMunicipalitiesApi);
