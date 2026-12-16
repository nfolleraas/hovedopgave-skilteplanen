import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { ApplicantType } from '../src/generated/prisma/enums.js';
import { localAdministratorEnabled } from '../src/modules/administrators/local-administrator.js';
import { developmentApplicantId } from '../src/modules/road-permit/development-applicant.js';
import { seedLocalAdministrator } from './seeders/administrator.seeder.js';
import { seedDemoSuperUser } from './seeders/case-worker.seeder.js';
import {
  seedMunicipalities,
  seedMunicipality,
} from './seeders/municipality.seeder.js';
import { seedDemoNotifications } from './seeders/notification.seeder.js';

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('DATABASE_URL must be set to seed the database.');
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

/**
 * Seeds the demo data and prints the municipality URL and superuser number.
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

  const municipality = await seedMunicipality(prisma);
  console.log(
    'Demo municipality:',
    `http://localhost:5173/sagsbehandler/kommuner/${municipality.id}`,
  );

  const superUser = await seedDemoSuperUser(prisma, municipality.id);
  console.log('Demo superuser:', superUser.employeeNumber);
  await seedDemoNotifications(prisma, superUser, developmentApplicantId);
  console.log(
    'Demo dashboard:',
    `http://localhost:5173/sagsbehandler/kommuner/${superUser.municipalityId}/dashboard`,
  );

  if (localAdministratorEnabled()) {
    await seedLocalAdministrator(prisma);
  }
}

try {
  await seed();
} finally {
  await prisma.$disconnect();
}
