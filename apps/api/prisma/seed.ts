import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { seedAdministrator } from './seeders/administrator.seeder.js';
import { seedApplicants } from './seeders/applicant.seeder.js';
import { seedDemoApplications } from './seeders/application.seeder.js';
import { seedCaseWorkers } from './seeders/case-worker.seeder.js';
import { seedMunicipalities } from './seeders/municipality.seeder.js';
import { seedDemoNotifications } from './seeders/notification.seeder.js';

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('DATABASE_URL must be set to seed the database.');
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

/**
 * Seeds development accounts and municipalities in dependency order.
 * @returns A promise that resolves when all seeders have completed
 */
export async function seed(): Promise<void> {
  const administrator = await seedAdministrator(prisma);
  console.log('Seeded demo administrator:', administrator.email);

  const municipalities = await seedMunicipalities(prisma);
  console.log('Seeded municipalities:', municipalities.length);

  const applicants = await seedApplicants(prisma);
  console.log('Seeded private applicant:', applicants.privateApplicant.uuid);
  console.log('Seeded business applicant:', applicants.businessApplicant.uuid);

  const caseWorkers = await seedCaseWorkers(prisma);
  console.log('Seeded case workers:', caseWorkers);

  await seedDemoApplications(prisma, caseWorkers, applicants);
  const superUser = caseWorkers.find(
    /**
     * Selects the Odense superuser for the demo cases.
     * @param worker - A seeded caseworker
     * @returns Whether the caseworker is the Odense demo superuser
     */
    (worker) => worker.employeeNumber === 'ODENSE001' && worker.isSuperUser,
  );
  if (!superUser) throw new Error('Missing seeded Odense superuser ODENSE001.');
  await seedDemoNotifications(
    prisma,
    superUser,
    applicants.privateApplicant.uuid,
  );
  console.log(
    'Demo dashboard:',
    `http://localhost:5173/sagsbehandler/kommuner/${superUser.municipalityId}/dashboard`,
  );
}

try {
  await seed();
} finally {
  await prisma.$disconnect();
}
