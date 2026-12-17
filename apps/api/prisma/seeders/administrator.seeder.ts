import type {
  Administrator,
  PrismaClient,
} from '../../src/generated/prisma/client.js';
import { PasswordService } from '../../src/modules/security/password/password.service.js';

/**
 * Seeds the demo administrator for local development and rejects production use.
 * @param prisma - The shared Prisma client owned by the seed entry point.
 * @returns The demo administrator available for password login.
 */
export async function seedAdministrator(
  prisma: PrismaClient,
): Promise<Administrator> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('The demo administrator must not be seeded in production.');
  }

  const passwordHash = await new PasswordService().hash('password');

  return prisma.administrator.upsert({
    where: { email: 'admin@example.test' },
    update: {},
    create: {
      name: 'Demo administrator',
      email: 'admin@example.test',
      passwordHash,
    },
  });
}
