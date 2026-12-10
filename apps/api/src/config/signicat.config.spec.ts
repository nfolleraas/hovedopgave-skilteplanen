import { createSignicatConfig } from './signicat.config.js';

const validEnvironment = {
  SIGNICAT_ENABLED: 'true',
  SIGNICAT_ISSUER_URL: 'https://example.sandbox.signicat.dev/auth/open/',
  SIGNICAT_CLIENT_ID: 'sandbox-client-id',
  SIGNICAT_CLIENT_SECRET: 'sandbox-client-secret',
  SIGNICAT_REDIRECT_URI: 'https://application.example/api/auth/mitid/callback',
  SIGNICAT_PRIVATE_SCOPES: 'openid profile mitid-extra',
  SIGNICAT_BUSINESS_SCOPES: 'openid profile mitid-extra mitid-business',
};

/**
 * Registers the configuration validation test scenarios.
 * @returns Nothing after registering the test cases.
 */
function describeSignicatConfig(): void {
  /**
   * Verifies that configuration normalizes a valid sandbox OIDC client configuration.
   * @returns Nothing after the configuration assertions complete.
   */
  function verifyNormalizedSignicatConfig(): void {
    expect(createSignicatConfig(validEnvironment)).toEqual({
      enabled: true,
      issuerUrl: 'https://example.sandbox.signicat.dev/auth/open',
      discoveryUrl:
        'https://example.sandbox.signicat.dev/auth/open/.well-known/openid-configuration',
      clientId: 'sandbox-client-id',
      clientSecret: 'sandbox-client-secret',
      redirectUri: 'https://application.example/api/auth/mitid/callback',
      privateScopes: ['openid', 'profile', 'mitid-extra'],
      businessScopes: ['openid', 'profile', 'mitid-extra', 'mitid-business'],
      acrValues: 'idp:mitid',
    });
  }

  it(
    'normalizes a valid sandbox OIDC client configuration',
    verifyNormalizedSignicatConfig,
  );

  /**
   * Verifies that configuration remains disabled without requiring provider credentials.
   * @returns Nothing after the configuration assertions complete.
   */
  function verifyDisabledSignicat(): void {
    expect(createSignicatConfig({})).toEqual({ enabled: false });
  }

  it(
    'remains disabled without requiring provider credentials',
    verifyDisabledSignicat,
  );

  /**
   * Verifies that configuration rejects an invalid enable flag.
   * @returns Nothing after the configuration assertions complete.
   */
  function verifySignicatEnableFlag(): void {
    expect(
      /**
       * Builds invalid Signicat configuration for the rejection assertion.
       * @returns The attempted configuration when validation succeeds.
       */
      () => createSignicatConfig({ SIGNICAT_ENABLED: 'sometimes' }),
    ).toThrow('SIGNICAT_ENABLED must be true or false.');
  }

  it('rejects an invalid enable flag', verifySignicatEnableFlag);

  it.each(['SIGNICAT_CLIENT_ID', 'SIGNICAT_CLIENT_SECRET'])(
    'rejects a missing %s',
    /**
     * Verifies that configuration rejects a missing for the selected setting.
     * @param name - The environment variable selected by the test.
     * @returns Nothing after the configuration assertions complete.
     */
    (name) => {
      expect(
        /**
         * Builds invalid Signicat configuration for the rejection assertion.
         * @returns The attempted configuration when validation succeeds.
         */
        () => createSignicatConfig({ ...validEnvironment, [name]: ' ' }),
      ).toThrow(`Missing required Signicat environment variable: ${name}`);
    },
  );

  it.each(['SIGNICAT_ISSUER_URL', 'SIGNICAT_REDIRECT_URI'])(
    'rejects an insecure %s',
    /**
     * Verifies that configuration rejects an insecure for the selected setting.
     * @param name - The environment variable selected by the test.
     * @returns Nothing after the configuration assertions complete.
     */
    (name) => {
      expect(
        /**
         * Builds invalid Signicat configuration for the rejection assertion.
         * @returns The attempted configuration when validation succeeds.
         */
        () =>
          createSignicatConfig({
            ...validEnvironment,
            [name]: 'http://application.example/api/auth/mitid/callback',
          }),
      ).toThrow(`${name} must be an absolute HTTPS URL`);
    },
  );

  /**
   * Verifies that configuration allows an HTTP localhost callback for local development.
   * @returns Nothing after the configuration assertions complete.
   */
  function verifyLocalSignicatCallback(): void {
    expect(
      createSignicatConfig({
        ...validEnvironment,
        SIGNICAT_REDIRECT_URI: 'http://localhost:5173/api/auth/mitid/callback',
      }),
    ).toMatchObject({
      redirectUri: 'http://localhost:5173/api/auth/mitid/callback',
    });
  }

  it(
    'allows an HTTP localhost callback for local development',
    verifyLocalSignicatCallback,
  );

  /**
   * Verifies that configuration requires the registered API callback path.
   * @returns Nothing after the configuration assertions complete.
   */
  function verifySignicatCallbackPath(): void {
    expect(
      /**
       * Builds invalid Signicat configuration for the rejection assertion.
       * @returns The attempted configuration when validation succeeds.
       */
      () =>
        createSignicatConfig({
          ...validEnvironment,
          SIGNICAT_REDIRECT_URI: 'https://application.example/wrong/callback',
        }),
    ).toThrow(
      'SIGNICAT_REDIRECT_URI must use the callback path /api/auth/mitid/callback.',
    );
  }

  it('requires the registered API callback path', verifySignicatCallbackPath);

  /**
   * Verifies that configuration requires identity scopes for private and business applicants.
   * @returns Nothing after the configuration assertions complete.
   */
  function verifySignicatIdentityScopes(): void {
    expect(
      /**
       * Builds invalid Signicat configuration for the rejection assertion.
       * @returns The attempted configuration when validation succeeds.
       */
      () =>
        createSignicatConfig({
          ...validEnvironment,
          SIGNICAT_PRIVATE_SCOPES: 'openid profile',
        }),
    ).toThrow(
      'SIGNICAT_PRIVATE_SCOPES is missing required scopes: mitid-extra.',
    );
    expect(
      /**
       * Builds invalid Signicat configuration for the rejection assertion.
       * @returns The attempted configuration when validation succeeds.
       */
      () =>
        createSignicatConfig({
          ...validEnvironment,
          SIGNICAT_BUSINESS_SCOPES: 'openid profile mitid-extra',
        }),
    ).toThrow(
      'SIGNICAT_BUSINESS_SCOPES is missing required scopes: mitid-business.',
    );
  }

  it(
    'requires identity scopes for private and business applicants',
    verifySignicatIdentityScopes,
  );
}

describe('createSignicatConfig', describeSignicatConfig);
