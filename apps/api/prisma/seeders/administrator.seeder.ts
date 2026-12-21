import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { localAdministratorId } from '../../src/modules/administrators/local-administrator.js';

/**
 * Creates the non-login administrator used in local development.
 * @param prisma - The development database client
 * @returns A promise that resolves when the test administrator exists
 */
export async function seedLocalAdministrator(
  prisma: PrismaClient,
): Promise<void> {
  await prisma.administrator.upsert({
    where: { uuid: localAdministratorId },
    update: {},
    create: {
      uuid: localAdministratorId,
      name: 'Lokal testadministrator',
      email: 'local-administrator@example.test',
      passwordHash: 'unprovisioned',
    },
  });
}
