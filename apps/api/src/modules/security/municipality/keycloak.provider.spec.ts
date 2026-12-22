import { createHash, type KeyObject } from 'node:crypto';
import {
  type CryptoKey,
  exportJWK,
  generateKeyPair,
  type JWK,
  SignJWT,
} from 'jose';
import type { KeycloakConfig } from '../../../config/keycloak.config.js';
import { KeycloakProvider } from './keycloak.provider.js';

const ISSUER = 'http://localhost:8080/realms/odense-municipality';
const BACKCHANNEL = 'http://keycloak:8080/realms/odense-municipality';
const odenseBinding = {
  municipalityId: 10017,
  issuer: ISSUER,
  municipalityClaim: '10017',
};
const DISCOVERY_URL = `${BACKCHANNEL}/.well-known/openid-configuration`;
const AUTHORIZATION_URL = `${ISSUER}/protocol/openid-connect/auth`;
const TOKEN_URL = `${BACKCHANNEL}/protocol/openid-connect/token`;
const JWKS_URL = `${BACKCHANNEL}/protocol/openid-connect/certs`;
const USERINFO_URL = `${BACKCHANNEL}/protocol/openid-connect/userinfo`;

const config: KeycloakConfig = {
  enabled: true,
  baseUrl: 'http://localhost:8080',
  backchannelBaseUrl: 'http://keycloak:8080',
  clientId: 'municipal-api',
  clientSecret: 'client-secret',
  redirectUri: 'http://localhost:5173/api/auth/municipality/callback',
  scopes: ['openid', 'profile'],
  requiredRole: 'caseworker',
};

/**
 * Defines the security test scenarios.
 * @returns Nothing after registering the tests.
 */
describe('KeycloakProvider', () => {
  let privateKey: CryptoKey | KeyObject;
  let publicJwk: JWK;

  /**
   * Initializes isolated fixtures before the security tests.
   * @returns A promise resolving after fixture setup.
   */
  beforeEach(async () => {
    const keyPair = await generateKeyPair('RS256', { extractable: true });
    privateKey = keyPair.privateKey;
    publicJwk = {
      ...(await exportJWK(keyPair.publicKey)),
      alg: 'RS256',
      kid: 'test-key',
      use: 'sig',
    };
  });

  /**
   * Restores test state and releases security test fixtures.
   * @returns Nothing after fixture cleanup.
   */
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /**
   * Accepts new bindings only for the configured host and matching claim.
   * @returns Nothing after checking the eligible provider bindings.
   */
  it('validates database realms before discovery', () => {
    const binding = {
      municipalityId: 42,
      municipalityClaim: '42',
      issuer: 'http://localhost:8080/realms/new-town',
    };
    const provider = new KeycloakProvider(config);
    expect(new KeycloakProvider({ enabled: false }).supports(binding)).toBe(
      false,
    );
    expect(provider.supports(binding)).toBe(true);
    const original = provider.forMunicipality(binding);
    const updated = provider.forMunicipality({
      ...binding,
      issuer: 'http://localhost:8080/realms/replacement',
    });
    expect(updated).not.toBe(original);
    expect(provider.supports({ ...binding, municipalityClaim: '43' })).toBe(
      false,
    );
    for (const issuer of [
      'https://other.example/realms/new-town',
      `${ISSUER}/extra`,
      `${ISSUER}?x`,
      `${ISSUER}#fragment`,
      'http://localhost:8080/realms/..',
    ]) {
      expect(provider.supports({ ...binding, issuer })).toBe(false);
    }
  });

  /**
   * Verifies a failed discovery request preserves the transport error.
   * @returns A promise resolving after the exception is checked.
   */
  it('reports a discovery outage during authorization', async () => {
    const cause = new DOMException('Timed out', 'TimeoutError');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(cause));
    const provider = new KeycloakProvider(config).forMunicipality(
      odenseBinding,
    );

    const result = provider.completeAuthorization('code', 'verifier', 'hash');

    await expect(result).rejects.toMatchObject({ status: 503, cause });
  });

  /**
   * Checks that invalid discovery URLs retain the original parsing error.
   * @returns A promise resolving after checking the endpoint error.
   */
  async function checkEndpointError(): Promise<void> {
    const document = { ...discoveryDocument(), token_endpoint: 'invalid' };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(document)));
    const provider = new KeycloakProvider(config).forMunicipality(
      odenseBinding,
    );

    await expect(
      provider.completeAuthorization('code', 'verifier', 'hash'),
    ).rejects.toMatchObject({
      message: 'Keycloak token endpoint is invalid.',
      cause: expect.any(TypeError),
    });
  }

  it('preserves the cause of an invalid token endpoint', checkEndpointError);

  /**
   * Verifies signing-key outages propagate through JWT verification.
   * @returns A promise resolving after the exception is checked.
   */
  it('reports a gateway failure when fetching signing keys', async () => {
    const token = await signedIdToken('nonce');
    const requests = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(discoveryDocument()))
      .mockResolvedValueOnce(
        jsonResponse({ access_token: 'access', id_token: token }),
      )
      .mockResolvedValueOnce(new Response('Bad gateway', { status: 502 }));
    vi.stubGlobal('fetch', requests);
    const provider = new KeycloakProvider(config).forMunicipality(
      odenseBinding,
    );

    const result = provider.completeAuthorization('code', 'verifier', 'hash');

    await expect(result).rejects.toMatchObject({ status: 503 });
  });

  it('preserves JSON parsing failures as the provider error cause' /**
   * Verifies malformed provider JSON retains its original parsing failure.
   * @returns A promise resolving when the error cause is checked.
   */, async (): Promise<void> => {
    const cause = new SyntaxError('Provider response parsing failed');
    const response = new Response('invalid json');
    vi.spyOn(response, 'json').mockRejectedValue(cause);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
    const provider = new KeycloakProvider(config).forMunicipality(
      odenseBinding,
    );

    const result = provider.createAuthorizationUrl({
      state: 'state',
      nonce: 'nonce',
      codeChallenge: 'challenge',
    });

    await expect(result).rejects.toMatchObject({
      message: 'Identity provider returned invalid JSON.',
      cause,
    });
  });

  /**
   * Builds a browser authorization URL from server-controlled settings.
   * @returns A promise resolving after the assertions complete.
   */
  it('builds a browser authorization URL from server-controlled settings', async () => {
    // Arrange
    vi.stubGlobal('fetch', discoveryFetch());
    const provider = new KeycloakProvider(config).forMunicipality(
      odenseBinding,
    );

    // Act
    const url = new URL(
      await provider.createAuthorizationUrl({
        state: 'state',
        nonce: 'nonce',
        codeChallenge: 'challenge',
      }),
    );

    // Assert
    expect(url.origin + url.pathname).toBe(AUTHORIZATION_URL);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: 'municipal-api',
      redirect_uri: config.redirectUri,
      response_type: 'code',
      scope: 'openid profile email',
      state: 'state',
      nonce: 'nonce',
      code_challenge: 'challenge',
      code_challenge_method: 'S256',
    });
  });

  /**
   * Isolates Aarhus discovery and rejects unsupported municipalities.
   * @returns A promise resolving after the assertions complete.
   */
  it('isolates Aarhus discovery and rejects unsupported municipalities', async () => {
    // Arrange
    const issuer = ISSUER.replace('odense', 'aarhus');
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        issuer,
        authorization_endpoint: `${issuer}/protocol/openid-connect/auth`,
        token_endpoint: `${issuer}/protocol/openid-connect/token`,
        jwks_uri: `${issuer}/protocol/openid-connect/certs`,
        userinfo_endpoint: `${issuer}/protocol/openid-connect/userinfo`,
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const provider = new KeycloakProvider(config);

    // Act
    const aarhus = provider.forMunicipality({
      municipalityId: 10025,
      municipalityClaim: '10025',
      issuer,
    });
    const cachedAarhus = provider.forMunicipality({
      municipalityId: 10025,
      municipalityClaim: '10025',
      issuer,
    });
    const odense = provider.forMunicipality(odenseBinding);
    const url = await aarhus.createAuthorizationUrl({
      state: 'state',
      nonce: 'nonce',
      codeChallenge: 'challenge',
    });
    /**
     * Invokes the operation expected to reject invalid authentication.
     * @returns The operation result, if authentication succeeds.
     */
    const action = () =>
      provider.forMunicipality({
        ...odenseBinding,
        issuer: 'https://other.example/realms/test',
      });

    // Assert
    expect(aarhus).toBe(cachedAarhus);
    expect(aarhus).not.toBe(odense);
    expect(url).toContain(`${issuer}/protocol/openid-connect/auth?`);
    expect(fetchMock).toHaveBeenCalledWith(
      DISCOVERY_URL.replace('odense', 'aarhus'),
      expect.any(Object),
    );
    expect(action).toThrow('Unsupported municipality.');
  });

  /**
   * Uses backchannel endpoints and returns normalized verified claims.
   * @returns A promise resolving after the assertions complete.
   */
  it('uses backchannel endpoints and returns normalized verified claims', async () => {
    // Arrange
    const nonce = 'expected-nonce';
    const fetchMock = providerFetch(await signedIdToken(nonce));
    vi.stubGlobal('fetch', fetchMock);
    const provider = new KeycloakProvider(config).forMunicipality(
      odenseBinding,
    );

    // Act
    const result = await provider.completeAuthorization(
      'authorization-code',
      'pkce-verifier',
      sha256Hex(nonce),
    );

    // Assert
    expect(result).toEqual({
      issuer: ISSUER,
      subject: 'keycloak-user-id',
      name: 'Anna Jensen',
      email: 'anna@example.test',
      municipalityClaim: '10017',
      roles: ['municipal-employee', 'caseworker'],
    });
    const requestedUrls =
      /**
       * Maps a fixture value to its expected representation.
       * @param options - The values for this parameterized scenario.
       * @returns The mapped fixture value.
       */
      fetchMock.mock.calls.map(([input]) => requestUrl(input));
    expect(requestedUrls).toEqual(
      expect.arrayContaining([
        DISCOVERY_URL,
        TOKEN_URL,
        JWKS_URL,
        USERINFO_URL,
      ]),
    );
    const tokenRequest =
      /**
       * Identifies the request or cookie used by the assertion.
       * @param options - The values for this parameterized scenario.
       * @returns Whether the fixture entry matches.
       */
      fetchMock.mock.calls.find(([input]) => requestUrl(input) === TOKEN_URL);
    expect(tokenRequest?.[1]?.headers).toMatchObject({
      authorization: `Basic ${Buffer.from(
        'municipal-api:client-secret',
      ).toString('base64')}`,
    });
    expect(tokenRequest?.[1]?.body?.toString()).toContain(
      'code_verifier=pkce-verifier',
    );
  });

  /**
   * Rejects a signed token with the wrong nonce.
   * @returns A promise resolving after the assertions complete.
   */
  it('rejects a signed token with the wrong nonce', async () => {
    // Arrange
    vi.stubGlobal('fetch', providerFetch(await signedIdToken('wrong-nonce')));
    const provider = new KeycloakProvider(config).forMunicipality(
      odenseBinding,
    );

    // Act
    const result = provider.completeAuthorization(
      'authorization-code',
      'pkce-verifier',
      sha256Hex('expected-nonce'),
    );

    // Assert
    await expect(result).rejects.toThrow(
      'Keycloak ID token claims are invalid.',
    );
  });

  /**
   * Rejects email claims without provider verification.
   * @returns A promise resolving after checking rejection.
   */
  it('rejects unverified email before synchronization', async () => {
    const nonce = 'expected-nonce';
    vi.stubGlobal(
      'fetch',
      providerFetch(await signedIdToken(nonce), 'keycloak-user-id', false),
    );
    await expect(
      new KeycloakProvider(config)
        .forMunicipality(odenseBinding)
        .completeAuthorization('code', 'verifier', sha256Hex(nonce)),
    ).rejects.toThrow('verified email');
  });

  /**
   * Rejects UserInfo belonging to another subject.
   * @returns A promise resolving after the assertions complete.
   */
  it('rejects UserInfo belonging to another subject', async () => {
    // Arrange
    const nonce = 'expected-nonce';
    const fetchMock = providerFetch(await signedIdToken(nonce), 'other-user');
    vi.stubGlobal('fetch', fetchMock);
    const provider = new KeycloakProvider(config).forMunicipality(
      odenseBinding,
    );

    // Act
    const result = provider.completeAuthorization(
      'authorization-code',
      'pkce-verifier',
      sha256Hex(nonce),
    );

    // Assert
    await expect(result).rejects.toThrow(
      'Keycloak UserInfo response is invalid.',
    );
  });

  /**
   * Creates a discovery response fixture.
   * @returns The fetch mock.
   */
  function discoveryFetch(): ReturnType<typeof vi.fn> {
    /**
     * Implements the mocked dependency for this test.
     * @returns A promise resolving to the mock response.
     */
    return vi.fn(async () => jsonResponse(discoveryDocument()));
  }

  /**
   * Creates provider HTTP response fixtures.
   * @param idToken - The signed ID token.
   * @param userInfoSubject - The UserInfo subject.
   * @param emailVerified - Whether the provider verified the email.
   * @returns The fetch mock.
   */
  function providerFetch(
    idToken: string,
    userInfoSubject = 'keycloak-user-id',
    emailVerified = true,
  ): ReturnType<typeof vi.fn> {
    /**
     * Implements the mocked dependency for this test.
     * @param input - The fixture value used by this operation.
     * @returns A promise resolving to the mock response.
     */
    return vi.fn(async (input: RequestInfo | URL) => {
      const url = requestUrl(input);

      if (url === DISCOVERY_URL) {
        return jsonResponse(discoveryDocument());
      }
      if (url === TOKEN_URL) {
        return jsonResponse({
          access_token: 'provider-access-token',
          id_token: idToken,
        });
      }
      if (url === JWKS_URL) {
        return jsonResponse({ keys: [publicJwk] });
      }
      if (url === USERINFO_URL) {
        return jsonResponse({
          sub: userInfoSubject,
          name: ' Anna Jensen ',
          email: 'Anna@Example.test',
          email_verified: emailVerified,
          municipality_id: '10017',
          realm_access: {
            roles: ['municipal-employee', 'caseworker'],
          },
        });
      }

      throw new Error(`Unexpected request: ${url}`);
    });
  }

  /**
   * Creates a trusted discovery document fixture.
   * @returns The provider discovery document.
   */
  function discoveryDocument(): Record<string, string> {
    return {
      issuer: ISSUER,
      authorization_endpoint: AUTHORIZATION_URL,
      token_endpoint: `${ISSUER}/protocol/openid-connect/token`,
      jwks_uri: `${ISSUER}/protocol/openid-connect/certs`,
      userinfo_endpoint: `${ISSUER}/protocol/openid-connect/userinfo`,
    };
  }

  /**
   * Signs an ID token fixture.
   * @param nonce - The nonce claim.
   * @returns The signed ID token.
   */
  function signedIdToken(nonce: string): Promise<string> {
    return new SignJWT({ nonce })
      .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
      .setIssuer(ISSUER)
      .setAudience('municipal-api')
      .setSubject('keycloak-user-id')
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(privateKey);
  }
});

/**
 * Creates a JSON response fixture.
 * @param value - The response body.
 * @returns The HTTP response.
 */
function jsonResponse(value: unknown): Response {
  return new Response(JSON.stringify(value), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

/**
 * Reads a fixture request URL.
 * @param input - The HTTP request input.
 * @returns The requested URL.
 */
function requestUrl(input: RequestInfo | URL): string {
  return input instanceof Request ? input.url : input.toString();
}

/**
 * Hashes an authentication fixture value.
 * @param value - The value to hash.
 * @returns The hexadecimal hash.
 */
function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}
