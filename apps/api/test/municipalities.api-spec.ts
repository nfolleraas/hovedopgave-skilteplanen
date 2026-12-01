import { randomInt, randomUUID } from 'node:crypto';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/modules/prisma/prisma.service.js';

describe('Municipalities API', () => {
  let app: INestApplication<App> | undefined;
  let prisma: PrismaService | undefined;
  const marker = randomUUID();
  const nameSuffix = marker
    .replaceAll('-', '')
    .replace(/\d/g, (digit) => 'ghijklmnop'.charAt(Number(digit)));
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

  beforeAll(async () => {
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
    prisma = app.get(PrismaService);
    await app.init();
  });

  afterAll(async () => {
    try {
      if (prisma) {
        await prisma.$transaction(async (tx) => {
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
            where: { id: { in: fixtures.map(({ id }) => id) } },
          });
          await tx.address.deleteMany({
            where: { uuid: { in: fixtures.map(({ addressId }) => addressId) } },
          });
        });
      }
    } finally {
      await app?.close();
    }
  });

  it('creates, updates, and reads a municipality through the public routes', async () => {
    if (!app) throw new Error('The test application did not start');
    const client = request(app.getHttpServer());
    await client
      .post('/api/municipalities')
      .send({ ...initial, name: 'Odense Kommune 😊' })
      .expect(400)
      .expect(({ body }) =>
        expect(body).toMatchObject({ code: 'invalidName' }),
      );
    const responses = await Promise.all([
      client.post('/api/municipalities').send(initial),
      client.post('/api/municipalities').send(initial),
    ]);
    expect(responses.map(({ status }) => status).sort()).toEqual([201, 409]);
    const created = responses.find(({ status }) => status === 201);
    if (!created)
      throw new Error('Expected the first municipality to be saved');
    expect(responses.find(({ status }) => status === 409)?.body).toMatchObject({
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
      .expect(({ body }) => expect(body).toMatchObject({ code: 'emailInUse' }));

    const path = `/api/municipalities/${created.body.id}`;
    const updated = {
      email: `updated-${marker}@example.test`,
      phoneNumber: String(randomInt(10_000_000, 100_000_000)),
      address: { ...initial.address, houseNumber: '4' },
    };

    await client
      .patch(path)
      .send({
        ...updated,
        name: `${initial.name} changed`,
        region: 'Region Sjælland',
      })
      .expect(400);
    await client
      .patch(path)
      .send({ ...updated, phoneNumber: '123' })
      .expect(400)
      .expect(({ body }) =>
        expect(body).toMatchObject({ code: 'invalidPhoneNumber' }),
      );

    await client.post('/api/municipalities').send(other).expect(201);
    await client
      .patch(path)
      .send({ ...updated, email: other.email.toUpperCase() })
      .expect(409)
      .expect(({ body }) => expect(body).toMatchObject({ code: 'emailInUse' }));
    await client
      .patch(path)
      .send({ ...updated, phoneNumber: other.phoneNumber })
      .expect(409)
      .expect(({ body }) =>
        expect(body).toMatchObject({ code: 'phoneNumberInUse' }),
      );
    await client.patch(path).send(updated).expect(200);

    const result = await client.get(path).expect(200);
    expect(result.body).toMatchObject({
      ...updated,
      name: initial.name,
      region: initial.region,
      addressId: created.body.addressId,
    });

    const sharedEmail = `concurrent-${marker}@example.test`;
    const concurrent = await Promise.all([
      client.post('/api/municipalities').send({
        ...other,
        name: `${initial.name} concurrent`,
        email: sharedEmail,
      }),
      client.patch(path).send({ ...updated, email: sharedEmail.toUpperCase() }),
    ]);
    const conflict = concurrent.find(({ status }) => status === 409);
    expect(conflict?.body).toMatchObject({ code: 'emailInUse' });
    expect(
      concurrent.filter(({ status }) => status === 200 || status === 201),
    ).toHaveLength(1);
  });
});
