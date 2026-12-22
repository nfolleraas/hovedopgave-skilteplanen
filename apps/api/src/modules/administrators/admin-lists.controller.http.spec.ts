import { Test } from '@nestjs/testing';
import request from 'supertest';
import { PrismaModule } from '../prisma/prisma.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthorizationModule } from '../security/authorization/authorization.module.js';
import { AdministratorsModule } from './administrators.module.js';

const contact = { name: 'Anna', email: 'anna@example.test' };

it.each([
  {
    path: 'administrators/municipalities',
    model: 'municipality',
    row: { ...contact, id: 7, region: 'Nordjylland', phoneNumber: '12345678' },
    select: {
      id: true,
      name: true,
      region: true,
      email: true,
      phoneNumber: true,
    },
  },
  {
    path: 'administrators/case-workers',
    model: 'caseWorker',
    row: {
      ...contact,
      employeeNumber: 'A1',
      municipalityId: 7,
      phoneNumber: '12345678',
      isSuperUser: false,
    },
    select: {
      employeeNumber: true,
      name: true,
      email: true,
      phoneNumber: true,
      municipalityId: true,
      isSuperUser: true,
    },
  },
  {
    path: 'administrators',
    model: 'administrator',
    row: { ...contact, uuid: 'admin-id' },
    select: { uuid: true, name: true, email: true },
  },
])(
  'GET /api/$path requests only dashboard fields in name order and disables caching',
  /**
   * Exercises the registered route and repository with a simulated database.
   * @param options - The endpoint, Prisma model, expected row and projection.
   * @returns A promise that resolves after closing the HTTP application.
   */
  async ({ path, model, row, select }) => {
    const findMany = vi.fn().mockResolvedValue([row]);
    const module = await Test.createTestingModule({
      imports: [PrismaModule, AuthorizationModule, AdministratorsModule],
    })
      .overrideProvider(PrismaService)
      .useValue({ [model]: { findMany } })
      .compile();
    const app = module.createNestApplication();
    app.setGlobalPrefix('api');
    try {
      await app.init();
      await request(app.getHttpServer())
        .get(`/api/${path}`)
        .expect('Cache-Control', 'no-store')
        .expect(200, [row]);
      expect(findMany).toHaveBeenCalledWith({
        select,
        orderBy: { name: 'asc' },
      });
    } finally {
      await app.close();
    }
  },
);
