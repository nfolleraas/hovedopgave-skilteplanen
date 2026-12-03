import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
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
 * Seeds development fixtures and prints the demo municipality URL.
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
}

try {
  await seed();
} finally {
  await prisma.$disconnect();
}
