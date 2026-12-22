import argon2 from 'argon2';
import { PasswordService } from './password.service.js';

/**
 * Defines the security test scenarios.
 * @returns Nothing after registering the tests.
 */
describe('PasswordService', () => {
  const service = new PasswordService();

  /**
   * Creates a salted Argon2id hash that verifies the supplied password.
   * @returns A promise resolving after the assertions complete.
   */
  it('creates a salted Argon2id hash that verifies the supplied password', async () => {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    const hash = await service.hash('correct horse battery staple');
    const result = await service.verify('correct horse battery staple', hash);

    // Assert
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(result).toBe(true);
  });

  /**
   * Returns false for a password mismatch.
   * @returns A promise resolving after the assertions complete.
   */
  it('returns false for a password mismatch', async () => {
    // Arrange
    const hash = await service.hash('correct horse battery staple');

    // Act
    const result = await service.verify('wrong password', hash);

    // Assert
    expect(result).toBe(false);
  });

  /**
   * Verifies corrupt persisted hashes fail visibly instead of returning a mismatch.
   * @returns A promise resolving when the verification failure is checked.
   */
  async function verifyMalformedHash(): Promise<void> {
    // Arrange
    const password = 'correct horse battery staple';
    const hash = 'not-an-argon2-hash';

    // Act
    const result = service.verify(password, hash);

    // Assert
    await expect(result).rejects.toMatchObject({
      message: 'Password verification failed.',
      cause: expect.any(Error),
    });
  }

  it('throws with context for a malformed persisted hash', verifyMalformedHash);

  /**
   * Verifies internal verification failures retain their original cause.
   * @returns A promise resolving when the error cause is checked.
   */
  async function verifyUnexpectedFailure(): Promise<void> {
    // Arrange
    const hash = await service.hash('correct horse battery staple');
    const cause = new Error('Argon2 internal verification failure');
    const verify = vi.spyOn(argon2, 'verify').mockRejectedValueOnce(cause);

    try {
      // Act
      const result = service.verify('correct horse battery staple', hash);

      // Assert
      await expect(result).rejects.toMatchObject({
        message: 'Password verification failed.',
        cause,
      });
    } finally {
      verify.mockRestore();
    }
  }

  it(
    'preserves unexpected Argon2 verification failures',
    verifyUnexpectedFailure,
  );
});
