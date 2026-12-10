import { createKeycloakConfig } from './keycloak.config.js';

const validEnvironment = {
  KEYCLOAK_ENABLED: 'true',
  KEYCLOAK_ISSUER_URL: 'http://localhost:8080/realms/odense-municipality',
  KEYCLOAK_BACKCHANNEL_REALM_URL:
    'http://keycloak:8080/realms/odense-municipality',
  KEYCLOAK_CLIENT_ID: 'municipal-api',
  KEYCLOAK_CLIENT_SECRET: 'test-client-secret',
  KEYCLOAK_REDIRECT_URI: 'http://localhost:5173/api/auth/municipality/callback',
  KEYCLOAK_SCOPES: 'openid profile',
  KEYCLOAK_REQUIRED_ROLE: 'caseworker',
};

/**
 * Registers the configuration validation test scenarios.
 * @returns Nothing after registering the test cases.
 */
function describeKeycloakConfig(): void {
  /**
   * Verifies that configuration stays disabled without requiring credentials.
   * @returns Nothing after the configuration assertions complete.
   */
  function verifyDisabledKeycloak(): void {
    expect(createKeycloakConfig({})).toEqual({ enabled: false });
  }

  it('stays disabled without requiring credentials', verifyDisabledKeycloak);

  /**
   * Verifies that configuration separates browser-facing issuer and Compose backchannel URLs.
   * @returns Nothing after the configuration assertions complete.
   */
  function verifyKeycloakEndpoints(): void {
    expect(createKeycloakConfig(validEnvironment)).toEqual({
      enabled: true,
      issuerUrl: 'http://localhost:8080/realms/odense-municipality',
      discoveryUrl:
        'http://keycloak:8080/realms/odense-municipality/.well-known/openid-configuration',
      backchannelRealmUrl: 'http://keycloak:8080/realms/odense-municipality',
      clientId: 'municipal-api',
      clientSecret: 'test-client-secret',
      redirectUri: 'http://localhost:5173/api/auth/municipality/callback',
      scopes: ['openid', 'profile'],
      requiredRole: 'caseworker',
    });
  }

  it(
    'separates browser-facing issuer and Compose backchannel URLs',
    verifyKeycloakEndpoints,
  );

  /**
   * Verifies that configuration requires the backend callback and core OpenID scopes.
   * @returns Nothing after the configuration assertions complete.
   */
  function verifyKeycloakCallbackAndScopes(): void {
    expect(
      /**
       * Builds invalid Keycloak configuration for the rejection assertion.
       * @returns The attempted configuration when validation succeeds.
       */
      () =>
        createKeycloakConfig({
          ...validEnvironment,
          KEYCLOAK_REDIRECT_URI: 'http://localhost:5173/wrong',
        }),
    ).toThrow(
      'KEYCLOAK_REDIRECT_URI must use the callback path /api/auth/municipality/callback.',
    );
    expect(
      /**
       * Builds invalid Keycloak configuration for the rejection assertion.
       * @returns The attempted configuration when validation succeeds.
       */
      () =>
        createKeycloakConfig({
          ...validEnvironment,
          KEYCLOAK_SCOPES: 'openid',
        }),
    ).toThrow('KEYCLOAK_SCOPES is missing required scopes: profile.');
  }

  it(
    'requires the backend callback and core OpenID scopes',
    verifyKeycloakCallbackAndScopes,
  );

  /**
   * Verifies that configuration rejects unsafe browser and backchannel URLs.
   * @returns Nothing after the configuration assertions complete.
   */
  function verifyKeycloakUrlSafety(): void {
    expect(
      /**
       * Builds invalid Keycloak configuration for the rejection assertion.
       * @returns The attempted configuration when validation succeeds.
       */
      () =>
        createKeycloakConfig({
          ...validEnvironment,
          KEYCLOAK_ISSUER_URL:
            'http://keycloak:8080/realms/odense-municipality',
        }),
    ).toThrow('KEYCLOAK_ISSUER_URL must be HTTPS');
    expect(
      /**
       * Builds invalid Keycloak configuration for the rejection assertion.
       * @returns The attempted configuration when validation succeeds.
       */
      () =>
        createKeycloakConfig({
          ...validEnvironment,
          KEYCLOAK_BACKCHANNEL_REALM_URL:
            'http://attacker.example/realms/odense-municipality',
        }),
    ).toThrow('KEYCLOAK_BACKCHANNEL_REALM_URL must be HTTPS');
  }

  it('rejects unsafe browser and backchannel URLs', verifyKeycloakUrlSafety);
}

describe('createKeycloakConfig', describeKeycloakConfig);
