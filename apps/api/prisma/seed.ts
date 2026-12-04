import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { ApplicantType } from '../src/generated/prisma/enums.js';
import { developmentApplicantId } from '../src/modules/road-permit/development-applicant.js';
import { seedMunicipalities } from './seeders/municipality.seeder.js';

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('DATABASE_URL must be set to seed the database.');
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

/**
 * Seeds the development database with the project's demonstration data.
 * @returns A promise that resolves when all seeders have completed
 */
export async function seed(): Promise<void> {
  const municipalities = await seedMunicipalities(prisma);
  console.log('Seeded municipalities:', municipalities.length);
  await prisma.applicant.upsert({
    where: { uuid: developmentApplicantId },
    update: {},
    create: {
      uuid: developmentApplicantId,
      type: ApplicantType.Private,
      name: 'Testansøger',
      phoneNumber: '00000000',
      email: 'road-permit-applicant@example.test',
    },
  });
}

try {
  await seed();
} finally {
  await prisma.$disconnect();
}
