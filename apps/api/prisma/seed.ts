import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { localAdministratorEnabled } from '../src/modules/administrators/local-administrator.js';
import { seedLocalAdministrator } from './seeders/administrator.seeder.js';
import { seedDemoApplications } from './seeders/application.seeder.js';
import { seedDemoSuperUser } from './seeders/case-worker.seeder.js';
import {
  seedMunicipalities,
  seedMunicipality,
} from './seeders/municipality.seeder.js';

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

  const municipality = await seedMunicipality(prisma);
  console.log(
    'Demo municipality:',
    `http://localhost:5173/sagsbehandler/kommuner/${municipality.id}`,
  );

  const superUser = await seedDemoSuperUser(prisma, municipality.id);
  console.log('Demo superuser:', superUser.employeeNumber);

  if (localAdministratorEnabled()) {
    await seedLocalAdministrator(prisma);
  }

  await seedDemoApplications(prisma, municipality.id, superUser.employeeNumber);
}

try {
  await seed();
} finally {
  await prisma.$disconnect();
}
