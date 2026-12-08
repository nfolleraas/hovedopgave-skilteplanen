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
   * Rejects a wrong password and malformed persisted hash.
   * @returns A promise resolving after the assertions complete.
   */
  it('rejects a wrong password and malformed persisted hash', async () => {
    // Arrange
    const hash = await service.hash('correct horse battery staple');

    // Act
    const result = await service.verify('wrong password', hash);
    const result1 = await service.verify(
      'correct horse battery staple',
      'not-an-argon2-hash',
    );

    // Assert
    expect(result).toBe(false);
    expect(result1).toBe(false);
  });
});
