import { PrismaClient } from '../generated/prisma/client.js';
import { PasswordService } from '../modules/security/password/password.service.js';

vi.mock(
  '../generated/prisma/client.js',
  /**
   * Isolates bootstrap from the database.
   * @returns A mock Prisma client constructor.
   */
  () => ({ PrismaClient: vi.fn() }),
);

/**
 * Verifies that an invalid email stops bootstrap before hashing or database use.
 * @returns A promise resolving after checking the startup failure.
 */
async function rejectInvalidEmail(): Promise<void> {
  vi.stubEnv('DATABASE_URL', 'postgresql://localhost/bootstrap_test');
  vi.stubEnv('BOOTSTRAP_ADMIN_NAME', 'Test Administrator');
  vi.stubEnv('BOOTSTRAP_ADMIN_EMAIL', 'invalid-address');
  vi.stubEnv('BOOTSTRAP_ADMIN_PASSWORD', 'test-password');
  const hash = vi
    .spyOn(PasswordService.prototype, 'hash')
    .mockResolvedValue('');

  try {
    await expect(import('./bootstrap-administrator.js')).rejects.toThrow(
      'BOOTSTRAP_ADMIN_EMAIL must be a valid email address.',
    );
    expect(hash).not.toHaveBeenCalled();
    expect(PrismaClient).not.toHaveBeenCalled();
  } finally {
    hash.mockRestore();
    vi.unstubAllEnvs();
  }
}

it(
  'rejects invalid bootstrap email before hashing or database use',
  rejectInvalidEmail,
);
