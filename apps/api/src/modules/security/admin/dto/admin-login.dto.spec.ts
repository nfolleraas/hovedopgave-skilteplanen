import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { AdminLoginDto } from './admin-login.dto.js';

const pipe = new ValidationPipe({
  forbidNonWhitelisted: true,
  transform: true,
  whitelist: true,
});

/**
 * Defines the AdminLoginDto unit tests.
 * @returns Nothing after registering the tests.
 */
describe('AdminLoginDto', () => {
  /**
   * Accepts string credentials without normalizing them.
   * @returns A promise resolving after the assertions complete.
   */
  it('accepts string credentials without normalizing them', async () => {
    // Arrange
    const input = { email: ' ADMIN@example.test ', password: ' password ' };

    // Act
    const result = await pipe.transform(input, {
      metatype: AdminLoginDto,
      type: 'body',
    });

    // Assert
    expect(result).toBeInstanceOf(AdminLoginDto);
    expect(result).toEqual(input);
  });

  /**
   * Rejects missing, non-string, or unknown fields.
   * @param input - The value for this parameterized scenario.
   * @returns A promise resolving after the assertions complete.
   */
  it.each([
    {},
    { email: 'admin@example.test' },
    { password: 'password' },
    { email: null, password: 'password' },
    { email: 123, password: 'password' },
    { email: ['admin@example.test'], password: 'password' },
    { email: 'admin@example.test', password: null },
    { email: 'admin@example.test', password: 123 },
    { email: 'admin@example.test', password: {} },
    {
      email: 'admin@example.test',
      password: 'password',
      role: 'ADMINISTRATOR',
    },
  ])('rejects missing, non-string, or unknown fields (%j)', async (input) => {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    const result = pipe.transform(input, {
      metatype: AdminLoginDto,
      type: 'body',
    });

    // Assert
    await expect(result).rejects.toBeInstanceOf(BadRequestException);
  });
});
