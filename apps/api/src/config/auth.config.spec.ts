import { afterEach, expect, it, vi } from 'vitest';

/**
 * Restores the environment and clears the startup configuration between tests.
 * @returns Nothing after restoring the test environment.
 */
function resetConfig(): void {
  vi.unstubAllEnvs();
  vi.resetModules();
}

afterEach(resetConfig);

it.each([
  ['AUTH_REFRESH_COOKIE_NAME', ' sk_access '],
  ['AUTH_ACCESS_COOKIE_NAME', 'bad name'],
  ['AUTH_REFRESH_COOKIE_NAME', 'bad;name'],
  ['AUTH_ACCESS_COOKIE_PATH', 'api'],
  ['AUTH_ACCESS_COOKIE_PATH', '/api/auth'],
  ['AUTH_REFRESH_COOKIE_PATH', '/api/auth/refresh'],
  ['AUTH_REFRESH_COOKIE_PATH', '/api/auth; Secure'],
])(
  'rejects %s set to "%s" at startup',
  /**
   * Checks that invalid cookie settings identify the offending variable.
   * @param name - The environment variable to override.
   * @param value - The invalid cookie setting.
   * @returns A promise resolving after startup rejects the configuration.
   */
  async (name, value): Promise<void> => {
    vi.stubEnv(name, value);
    await expect(import('./auth.config.js')).rejects.toThrow(name);
  },
);

it.each([
  ['/api', '/api/auth'],
  ['/api/', '/api/auth/'],
  ['/', '/api'],
])(
  'accepts access path %s and refresh path %s',
  /**
   * Checks that valid cookie paths are preserved for setting and clearing.
   * @param accessPath - The path covering protected API routes.
   * @param refreshPath - The path covering refresh and logout.
   * @returns A promise resolving after checking the startup configuration.
   */
  async (accessPath, refreshPath): Promise<void> => {
    vi.stubEnv('AUTH_ACCESS_COOKIE_PATH', accessPath);
    vi.stubEnv('AUTH_REFRESH_COOKIE_PATH', refreshPath);
    const { authConfig } = await import('./auth.config.js');
    expect(authConfig.cookies).toMatchObject({ accessPath, refreshPath });
  },
);
