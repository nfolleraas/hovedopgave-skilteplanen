import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/generated/prisma/client.js';

const connectionString = process.env.E2E_DATABASE_URL;
const name = process.argv[2];

const testNamePattern = /^Testkommune [a-p]{32}$/;

if (!connectionString || !name || !testNamePattern.test(name)) {
  throw new Error(
    'Expected E2E_DATABASE_URL and a Playwright municipality name.',
  );
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

try {
  await prisma.$transaction(
    /**
     * Removes the Playwright municipality and its address in one transaction.
     * @param tx - The cleanup transaction
     * @returns A promise that resolves after deletion
     */
    async (tx) => {
      const municipalities = await tx.municipality.findMany({
        where: { name },
        select: { id: true, addressId: true },
      });
      await tx.municipality.deleteMany({
        where: {
          id: {
            in: municipalities.map(
              /**
               * Reads the identifier of the fixture municipality.
               * @param options - The fixture municipality
               * @returns The selected identifier
               */
              ({ id }) => id,
            ),
          },
        },
      });
      await tx.address.deleteMany({
        where: {
          uuid: {
            in: municipalities.map(
              /**
               * Reads the identifier of the fixture address.
               * @param options - The fixture municipality
               * @returns The selected identifier
               */
              ({ addressId }) => addressId,
            ),
          },
        },
      });
    },
  );
} finally {
  await prisma.$disconnect();
}
