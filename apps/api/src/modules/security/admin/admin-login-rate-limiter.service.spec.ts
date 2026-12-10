import { AdminLoginRateLimiter } from './admin-login-rate-limiter.service.js';

/**
 * Defines the security test scenarios.
 * @returns Nothing after registering the tests.
 */
describe('AdminLoginRateLimiter', () => {
  let limiter: AdminLoginRateLimiter;

  /**
   * Initializes isolated fixtures before the security tests.
   * @returns Nothing after fixture setup.
   */
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-18T12:00:00.000Z'));
    limiter = new AdminLoginRateLimiter();
  });

  /**
   * Restores test state and releases security test fixtures.
   * @returns Nothing after fixture cleanup.
   */
  afterEach(() => {
    vi.useRealTimers();
  });

  /**
   * Limits repeated failures by e-mail and IP address.
   * @returns Nothing after the assertions complete.
   */
  it('limits repeated failures by e-mail and IP address', () => {
    // Arrange
    for (let count = 0; count < 5; count += 1) {
      limiter.recordFailure('admin@example.com', '127.0.0.1');
    }

    // Act
    const result = limiter.isAllowed('admin@example.com', '127.0.0.1');
    const sameIpAllowed = limiter.isAllowed('other@example.com', '127.0.0.1');
    const sameEmailAllowed = limiter.isAllowed(
      'admin@example.com',
      '127.0.0.2',
    );

    // Assert
    expect(result).toBe(false);
    expect(sameIpAllowed).toBe(false);
    expect(sameEmailAllowed).toBe(false);
  });

  /**
   * Allows login attempts again after the rate-limit window.
   * @returns Nothing after the assertions complete.
   */
  it('allows login attempts again after the rate-limit window', () => {
    // Arrange
    for (let count = 0; count < 5; count += 1) {
      limiter.recordFailure('admin@example.com', '127.0.0.1');
    }
    vi.advanceTimersByTime(15 * 60 * 1_000);

    // Act
    const result = limiter.isAllowed('admin@example.com', '127.0.0.1');

    // Assert
    expect(result).toBe(true);
  });

  /**
   * Clears counters after a successful login.
   * @returns Nothing after the assertions complete.
   */
  it('clears counters after a successful login', () => {
    // Arrange
    limiter.recordFailure('admin@example.com', '127.0.0.1');

    // Act
    limiter.reset('admin@example.com', '127.0.0.1');
    const result = limiter.isAllowed('admin@example.com', '127.0.0.1');

    // Assert
    expect(result).toBe(true);
  });
});
