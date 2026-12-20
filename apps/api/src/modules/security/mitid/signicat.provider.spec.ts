import { createHash, type KeyObject } from 'node:crypto';
import {
  type CryptoKey,
  exportJWK,
  generateKeyPair,
  type JWK,
  SignJWT,
} from 'jose';
import type { SignicatConfig } from '../../../config/signicat.config.js';
import { SignicatProvider } from './signicat.provider.js';

const ISSUER = 'https://tenant.sandbox.signicat.dev/auth/open';
const DISCOVERY_URL = `${ISSUER}/.well-known/openid-configuration`;
const AUTHORIZATION_URL = `${ISSUER}/connect/authorize`;
const TOKEN_URL = `${ISSUER}/connect/token`;
const JWKS_URL = `${ISSUER}/.well-known/jwks.json`;
const USERINFO_URL = `${ISSUER}/connect/userinfo`;

const config: SignicatConfig = {
  enabled: true,
  issuerUrl: ISSUER,
  discoveryUrl: DISCOVERY_URL,
  clientId: 'client-id',
  clientSecret: 'client-secret',
  redirectUri: 'https://application.example/api/auth/mitid/callback',
  privateScopes: ['openid', 'profile', 'mitid-extra'],
  businessScopes: ['openid', 'profile', 'mitid-extra', 'mitid-business'],
};

/**
 * Defines the security test scenarios.
 * @returns Nothing after registering the tests.
 */
describe('SignicatProvider', () => {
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
   * Verifies a failed discovery request preserves the transport error.
   * @returns A promise resolving after the exception is checked.
   */
  it('reports a discovery outage during authorization', async () => {
    const cause = new TypeError('fetch failed');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(cause));
    const provider = new SignicatProvider(config);

    const result = provider.completeAuthorization('code', 'verifier', 'hash');

    await expect(result).rejects.toMatchObject({ status: 503, cause });
  });

  /**
   * Checks the HTTP status before parsing a gateway error page.
   * @returns A promise resolving after the exception is checked.
   */
  it('reports a gateway failure even with a non-JSON body', async () => {
    const response = new Response('Bad gateway', { status: 502 });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
    const provider = new SignicatProvider(config);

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
    const provider = new SignicatProvider(config);

    const result = provider.createAuthorizationUrl({
      loginType: 'PRIVATE_APPLICANT',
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
   * Builds server-controlled private and business authorization requests.
   * @returns A promise resolving after the assertions complete.
   */
  it('builds server-controlled private and business authorization requests', async () => {
    // Arrange
    const fetchMock = discoveryFetch();
    vi.stubGlobal('fetch', fetchMock);
    const provider = new SignicatProvider(config);

    // Act
    const privateUrl = new URL(
      await provider.createAuthorizationUrl({
        loginType: 'PRIVATE_APPLICANT',
        state: 'state',
        nonce: 'nonce',
        codeChallenge: 'challenge',
      }),
    );
    const businessUrl = new URL(
      await provider.createAuthorizationUrl({
        loginType: 'BUSINESS_APPLICANT',
        state: 'business-state',
        nonce: 'business-nonce',
        codeChallenge: 'business-challenge',
      }),
    );

    // Assert
    expect(privateUrl.origin + privateUrl.pathname).toBe(AUTHORIZATION_URL);
    expect(Object.fromEntries(privateUrl.searchParams)).toMatchObject({
      client_id: 'client-id',
      redirect_uri: config.redirectUri,
      response_type: 'code',
      scope: 'openid profile mitid-extra',
      state: 'state',
      nonce: 'nonce',
      code_challenge: 'challenge',
      code_challenge_method: 'S256',
      acr_values: 'idp:mitid',
    });
    expect(Object.fromEntries(businessUrl.searchParams)).toMatchObject({
      scope: 'openid profile mitid-extra mitid-business',
      acr_values: 'idp:mitid-business',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  /**
   * Exchanges the code and verifies signature, issuer, audience, expiry, and nonce.
   * @returns A promise resolving after the assertions complete.
   */
  it('exchanges the code and verifies signature, issuer, audience, expiry, and nonce', async () => {
    // Arrange
    const nonce = 'expected-nonce';
    const idToken = await signedIdToken(nonce);
    const fetchMock =
      /**
       * Implements the mocked dependency for this test.
       * @param input - The fixture value used by this operation.
       * @returns A promise resolving to the mock response.
       */
      vi.fn(async (input: RequestInfo | URL) => {
        const url = requestUrl(input);

        if (url === DISCOVERY_URL) {
          return jsonResponse(discoveryDocument());
        }
        if (url === TOKEN_URL) {
          return jsonResponse({
            access_token: 'provider-access-token',
            token_type: 'Bearer',
            id_token: idToken,
          });
        }
        if (url === JWKS_URL) {
          return jsonResponse({ keys: [publicJwk] });
        }
        if (url === USERINFO_URL) {
          return jsonResponse({
            sub: 'provider-subject',
            mitid_uuid: 'f5276262-9145-4616-8faf-23e8e683d665',
            mitid_organisation_cvr: '95338926',
            mitid_employee_uuid: 'eea6df96-c347-4cd3-ab08-7df0af052e83',
          });
        }

        throw new Error(`Unexpected request: ${url}`);
      });
    vi.stubGlobal('fetch', fetchMock);
    const provider = new SignicatProvider(config);

    // Act
    const result = await provider.completeAuthorization(
      'authorization-code',
      'pkce-verifier',
      sha256Hex(nonce),
    );

    // Assert
    expect(result).toMatchObject({
      issuer: ISSUER,
      subject: 'provider-subject',
      mitidUuid: 'f5276262-9145-4616-8faf-23e8e683d665',
      organisationCvr: '95338926',
      employeeUuid: 'eea6df96-c347-4cd3-ab08-7df0af052e83',
    });
    const tokenRequest =
      /**
       * Identifies the request or cookie used by the assertion.
       * @param options - The values for this parameterized scenario.
       * @returns Whether the fixture entry matches.
       */
      fetchMock.mock.calls.find(([input]) => requestUrl(input) === TOKEN_URL);
    const tokenOptions = tokenRequest?.[1] as RequestInit;
    expect(tokenOptions.headers).toMatchObject({
      authorization: `Basic ${Buffer.from('client-id:client-secret').toString(
        'base64',
      )}`,
    });
    expect(tokenOptions.body?.toString()).toContain(
      'grant_type=authorization_code',
    );
    expect(tokenOptions.body?.toString()).toContain(
      'code_verifier=pkce-verifier',
    );
  });

  /**
   * Rejects a signed ID token with the wrong nonce.
   * @returns A promise resolving after the assertions complete.
   */
  it('rejects a signed ID token with the wrong nonce', async () => {
    // Arrange
    const idToken = await signedIdToken('returned-nonce');
    vi.stubGlobal(
      'fetch',
      /**
       * Implements the mocked dependency for this test.
       * @param input - The fixture value used by this operation.
       * @returns A promise resolving to the mock response.
       */
      vi.fn(async (input: RequestInfo | URL) => {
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

        throw new Error(`Unexpected request: ${url}`);
      }),
    );
    const provider = new SignicatProvider(config);

    // Act
    const result = provider.completeAuthorization(
      'authorization-code',
      'pkce-verifier',
      sha256Hex('different-nonce'),
    );

    // Assert
    await expect(result).rejects.toThrow(
      'Signicat ID token claims are invalid.',
    );
  });

  /**
   * Rejects UserInfo data for a different subject.
   * @returns A promise resolving after the assertions complete.
   */
  it('rejects UserInfo data for a different subject', async () => {
    // Arrange
    const nonce = 'expected-nonce';
    const idToken = await signedIdToken(nonce);
    vi.stubGlobal(
      'fetch',
      /**
       * Implements the mocked dependency for this test.
       * @param input - The fixture value used by this operation.
       * @returns A promise resolving to the mock response.
       */
      vi.fn(async (input: RequestInfo | URL) => {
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
            sub: 'different-subject',
            mitid_uuid: 'f5276262-9145-4616-8faf-23e8e683d665',
          });
        }

        throw new Error(`Unexpected request: ${url}`);
      }),
    );
    const provider = new SignicatProvider(config);

    // Act
    const result = provider.completeAuthorization(
      'authorization-code',
      'pkce-verifier',
      sha256Hex(nonce),
    );

    // Assert
    await expect(result).rejects.toThrow(
      'Signicat UserInfo response is invalid.',
    );
  });

  /**
   * Rejects an invalid MitID UUID claim.
   * @returns A promise resolving after the assertions complete.
   */
  it('rejects an invalid MitID UUID claim', async () => {
    // Arrange
    const nonce = 'expected-nonce';
    const idToken = await signedIdToken(nonce);
    vi.stubGlobal(
      'fetch',
      /**
       * Implements the mocked dependency for this test.
       * @param input - The fixture value used by this operation.
       * @returns A promise resolving to the mock response.
       */
      vi.fn(async (input: RequestInfo | URL) => {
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
            sub: 'provider-subject',
            mitid_uuid: 'not-a-uuid',
          });
        }

        throw new Error(`Unexpected request: ${url}`);
      }),
    );
    const provider = new SignicatProvider(config);

    // Act
    const result = provider.completeAuthorization(
      'authorization-code',
      'pkce-verifier',
      sha256Hex(nonce),
    );

    // Assert
    await expect(result).rejects.toThrow(
      'Signicat mitid_uuid claim is invalid.',
    );
  });

  /**
   * Rejects an invalid organization CVR claim.
   * @returns A promise resolving after the assertions complete.
   */
  it('rejects an invalid organization CVR claim', async () => {
    // Arrange
    const nonce = 'expected-nonce';
    const idToken = await signedIdToken(nonce);
    vi.stubGlobal(
      'fetch',
      /**
       * Implements the mocked dependency for this test.
       * @param input - The fixture value used by this operation.
       * @returns A promise resolving to the mock response.
       */
      vi.fn(async (input: RequestInfo | URL) => {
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
            sub: 'provider-subject',
            mitid_organisation_cvr: 'invalid-cvr',
            mitid_employee_uuid: 'eea6df96-c347-4cd3-ab08-7df0af052e83',
          });
        }

        throw new Error(`Unexpected request: ${url}`);
      }),
    );
    const provider = new SignicatProvider(config);

    // Act
    const result = provider.completeAuthorization(
      'authorization-code',
      'pkce-verifier',
      sha256Hex(nonce),
    );

    // Assert
    await expect(result).rejects.toThrow(
      'Signicat mitid_organisation_cvr claim is invalid.',
    );
  });

  /**
   * Creates a provider discovery fetch mock.
   * @returns The fixture result.
   */
  function discoveryFetch(): ReturnType<typeof vi.fn> {
    /**
     * Implements the mocked dependency for this test.
     * @returns A promise resolving to the mock response.
     */
    return vi.fn(async () => jsonResponse(discoveryDocument()));
  }

  /**
   * Creates the provider discovery document fixture.
   * @returns The fixture result.
   */
  function discoveryDocument(): Record<string, string> {
    return {
      issuer: ISSUER,
      authorization_endpoint: AUTHORIZATION_URL,
      token_endpoint: TOKEN_URL,
      jwks_uri: JWKS_URL,
      userinfo_endpoint: USERINFO_URL,
    };
  }

  /**
   * Signs an ID token fixture for provider validation.
   * @param nonce - The fixture value used by this operation.
   * @returns The fixture result.
   */
  async function signedIdToken(nonce: string): Promise<string> {
    return new SignJWT({ nonce })
      .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
      .setIssuer(ISSUER)
      .setAudience('client-id')
      .setSubject('provider-subject')
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(privateKey);
  }
});

/**
 * Creates a JSON response fixture.
 * @param value - The fixture value used by this operation.
 * @returns The fixture result.
 */
function jsonResponse(value: unknown): Response {
  return new Response(JSON.stringify(value), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

/**
 * Reads the URL from a fixture request.
 * @param input - The fixture value used by this operation.
 * @returns The fixture result.
 */
function requestUrl(input: RequestInfo | URL): string {
  return input instanceof Request ? input.url : input.toString();
}

/**
 * Hashes a fixture value with SHA-256.
 * @param value - The fixture value used by this operation.
 * @returns The fixture result.
 */
function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}
