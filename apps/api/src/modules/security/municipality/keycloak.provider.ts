import { createHash, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { isEmail } from 'class-validator';
import {
  createRemoteJWKSet,
  customFetch,
  type JWTVerifyGetKey,
  jwtVerify,
} from 'jose';
import {
  KEYCLOAK_CONFIG,
  type KeycloakConfig,
} from '../../../config/keycloak.config.js';
import { fetchProvider, readJsonObject } from '../provider-http.utils.js';
import type {
  MunicipalityAuthorizationRequest,
  MunicipalityLoginRealm,
  VerifiedKeycloakIdentity,
} from './municipality.types.js';

type RealmConfig = Extract<KeycloakConfig, { enabled: true }> & {
  issuerUrl: string;
  backchannelRealmUrl: string;
  discoveryUrl: string;
};

type KeycloakDiscovery = {
  authorizationEndpoint: string;
  tokenEndpoint: string;
  jwksUri: string;
  userInfoEndpoint: string;
};

const municipalityRealms = new Map([
  [10_017, 'odense-municipality'],
  [10_025, 'aarhus-municipality'],
]);

@Injectable()
export class KeycloakProvider {
  private discoveryPromise?: Promise<KeycloakDiscovery>;
  private jwks?: JWTVerifyGetKey;
  private readonly municipalityProviders = new Map<number, KeycloakProvider>();

  constructor(
    @Inject(KEYCLOAK_CONFIG)
    private readonly config: KeycloakConfig | RealmConfig,
  ) {}

  /**
   * Lists enabled realms using the same issuer configuration as login.
   * @returns The provider bindings eligible for municipality login.
   */
  loginRealms(): MunicipalityLoginRealm[] {
    if (!this.config.enabled) return [];

    const realms: MunicipalityLoginRealm[] = [];
    for (const municipalityId of municipalityRealms.keys()) {
      const provider = this.forMunicipality(municipalityId);
      realms.push({
        municipalityId,
        issuer: provider.enabledConfig().issuerUrl,
        municipalityClaim: String(municipalityId),
      });
    }
    return realms;
  }

  /**
   * Resolves a supported realm using only server-controlled municipality mappings.
   * @param municipalityId - The stable seeded municipality ID.
   * @returns A cached provider with isolated discovery and signing keys.
   */
  forMunicipality(municipalityId: number): KeycloakProvider {
    const realm = municipalityRealms.get(municipalityId);
    if (!realm) throw new Error('Unsupported municipality.');

    const config = this.config;
    if (!config.enabled) {
      throw new Error('Keycloak authentication is disabled.');
    }
    let provider = this.municipalityProviders.get(municipalityId);
    if (!provider) {
      const issuerUrl = new URL(`/realms/${realm}`, config.baseUrl).toString();
      const backchannelRealmUrl = new URL(
        `/realms/${realm}`,
        config.backchannelBaseUrl,
      ).toString();
      provider = new KeycloakProvider({
        ...config,
        issuerUrl,
        backchannelRealmUrl,
        discoveryUrl: `${backchannelRealmUrl}/.well-known/openid-configuration`,
      });
      this.municipalityProviders.set(municipalityId, provider);
    }
    return provider;
  }

  /**
   * Creates an authorization URL for this provider realm.
   * @param request - The state, nonce, and PKCE challenge.
   * @returns The browser authorization URL.
   */
  async createAuthorizationUrl(
    request: MunicipalityAuthorizationRequest,
  ): Promise<string> {
    const config = this.enabledConfig();
    const discovery = await this.getDiscovery();
    const authorizationUrl = new URL(discovery.authorizationEndpoint);

    authorizationUrl.search = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: config.redirectUri,
      response_type: 'code',
      scope: [...new Set([...config.scopes, 'email'])].join(' '),
      state: request.state,
      nonce: request.nonce,
      code_challenge: request.codeChallenge,
      code_challenge_method: 'S256',
    }).toString();

    return authorizationUrl.toString();
  }

  /**
   * Exchanges the code and verifies the municipal identity.
   * @param code - The returned authorization code.
   * @param pkceVerifier - The stored PKCE verifier.
   * @param expectedNonceHash - The stored nonce hash.
   * @returns The verified identity claims.
   */
  async completeAuthorization(
    code: string,
    pkceVerifier: string,
    expectedNonceHash: string,
  ): Promise<VerifiedKeycloakIdentity> {
    const config = this.enabledConfig();
    const discovery = await this.getDiscovery();
    const response = await fetchProvider(discovery.tokenEndpoint, {
      method: 'POST',
      signal: AbortSignal.timeout(5_000),
      headers: {
        accept: 'application/json',
        authorization: `Basic ${Buffer.from(
          `${config.clientId}:${config.clientSecret}`,
        ).toString('base64')}`,
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: config.redirectUri,
        code_verifier: pkceVerifier,
      }),
    });
    const tokenResponse = await readJsonObject(response);
    const idToken = tokenResponse.id_token;
    const accessToken = tokenResponse.access_token;

    if (
      !response.ok ||
      typeof idToken !== 'string' ||
      typeof accessToken !== 'string'
    ) {
      throw new Error('Keycloak token exchange failed.');
    }

    const { payload } = await jwtVerify(idToken, this.getJwks(discovery), {
      issuer: config.issuerUrl,
      audience: config.clientId,
      algorithms: ['RS256'],
      clockTolerance: 5,
    });

    if (
      typeof payload.sub !== 'string' ||
      payload.sub.length === 0 ||
      typeof payload.iss !== 'string' ||
      typeof payload.nonce !== 'string' ||
      !hashesMatch(hashValue(payload.nonce), expectedNonceHash)
    ) {
      throw new Error('Keycloak ID token claims are invalid.');
    }

    const userInfo = await this.fetchUserInfo(
      discovery.userInfoEndpoint,
      accessToken,
      payload.sub,
    );
    const municipalityClaim = requiredStringClaim(
      userInfo.municipality_id ?? payload.municipality_id,
      'municipality_id',
    );
    const roles = readRealmRoles(userInfo.realm_access ?? payload.realm_access);

    const name = requiredStringClaim(
      userInfo.name ?? payload.name,
      'name',
    ).normalize('NFC');
    const emailClaims = userInfo.email === undefined ? payload : userInfo;
    const email = requiredStringClaim(emailClaims.email, 'email').toLowerCase();
    if (emailClaims.email_verified !== true || !isEmail(email)) {
      throw new Error('Keycloak must supply a verified email address.');
    }

    return {
      issuer: payload.iss.replace(/\/$/, ''),
      subject: payload.sub,
      name,
      email,
      municipalityClaim,
      roles,
    };
  }

  /**
   * Fetches claims for the verified token subject.
   * @param endpoint - The configured UserInfo endpoint.
   * @param accessToken - The provider access token.
   * @param expectedSubject - The verified ID token subject.
   * @returns The validated UserInfo claims.
   */
  private async fetchUserInfo(
    endpoint: string,
    accessToken: string,
    expectedSubject: string,
  ): Promise<Record<string, unknown>> {
    const response = await fetchProvider(endpoint, {
      headers: {
        accept: 'application/json',
        authorization: `Bearer ${accessToken}`,
      },
      signal: AbortSignal.timeout(5_000),
    });
    const userInfo = await readJsonObject(response);

    if (!response.ok || userInfo.sub !== expectedSubject) {
      throw new Error('Keycloak UserInfo response is invalid.');
    }

    return userInfo;
  }

  /**
   * Requires enabled Keycloak configuration.
   * @returns The enabled provider configuration.
   */
  private enabledConfig(): RealmConfig {
    if (!this.config.enabled) {
      throw new Error('Keycloak authentication is disabled.');
    }

    if (!('issuerUrl' in this.config)) {
      throw new Error('Select a municipality before using Keycloak.');
    }
    return this.config;
  }

  /**
   * Caches discovery while allowing retries after failures.
   * @returns The validated realm endpoints.
   */
  private async getDiscovery(): Promise<KeycloakDiscovery> {
    if (!this.discoveryPromise) {
      this.discoveryPromise = this.fetchDiscovery();
    }

    try {
      return await this.discoveryPromise;
    } catch (error) {
      this.discoveryPromise = undefined;
      throw error;
    }
  }

  /**
   * Loads and validates this realm's discovery document.
   * @returns The validated provider endpoints.
   */
  private async fetchDiscovery(): Promise<KeycloakDiscovery> {
    const config = this.enabledConfig();
    const response = await fetchProvider(config.discoveryUrl, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(5_000),
    });
    const document = await readJsonObject(response);

    if (!response.ok || normalizeIssuer(document.issuer) !== config.issuerUrl) {
      throw new Error('Keycloak discovery document is invalid.');
    }

    return {
      authorizationEndpoint: requireFrontendEndpoint(
        document.authorization_endpoint,
        'authorization endpoint',
        config,
      ),
      tokenEndpoint: toBackchannelEndpoint(
        document.token_endpoint,
        'token endpoint',
        config,
      ),
      jwksUri: toBackchannelEndpoint(
        document.jwks_uri,
        'JWKS endpoint',
        config,
      ),
      userInfoEndpoint: toBackchannelEndpoint(
        document.userinfo_endpoint,
        'UserInfo endpoint',
        config,
      ),
    };
  }

  /**
   * Caches the signing keys for this provider realm.
   * @param discovery - The validated discovery endpoints.
   * @returns The remote signing key resolver.
   */
  private getJwks(discovery: KeycloakDiscovery): JWTVerifyGetKey {
    if (!this.jwks) {
      this.jwks = createRemoteJWKSet(new URL(discovery.jwksUri), {
        [customFetch]: fetchProvider,
      });
    }

    return this.jwks;
  }
}

/**
 * Normalizes a provider issuer claim.
 * @param value - The untrusted issuer value.
 * @returns The normalized issuer when it is a string.
 */
function normalizeIssuer(value: unknown): string | undefined {
  return typeof value === 'string' ? value.replace(/\/$/, '') : undefined;
}

/**
 * Validates a browser endpoint against the configured issuer.
 * @param value - The untrusted endpoint.
 * @param label - The endpoint description.
 * @param config - The enabled realm configuration.
 * @returns The validated endpoint URL.
 */
function requireFrontendEndpoint(
  value: unknown,
  label: string,
  config: RealmConfig,
): string {
  const endpoint = requiredEndpoint(value, label);
  const issuer = new URL(config.issuerUrl);

  if (
    endpoint.origin !== issuer.origin ||
    !endpoint.pathname.startsWith(`${issuer.pathname}/`)
  ) {
    throw new Error(
      `Keycloak ${label} does not belong to the configured realm.`,
    );
  }

  return endpoint.toString();
}

/**
 * Maps a realm endpoint to its configured backchannel host.
 * @param value - The untrusted endpoint.
 * @param label - The endpoint description.
 * @param config - The enabled realm configuration.
 * @returns The backchannel endpoint URL.
 */
function toBackchannelEndpoint(
  value: unknown,
  label: string,
  config: RealmConfig,
): string {
  const endpoint = requiredEndpoint(value, label);
  const issuer = new URL(config.issuerUrl);
  const configuredBackchannel = new URL(config.backchannelRealmUrl);
  const basePath = endpoint.pathname.startsWith(`${issuer.pathname}/`)
    ? issuer.pathname
    : configuredBackchannel.pathname;

  if (!endpoint.pathname.startsWith(`${basePath}/`)) {
    throw new Error(
      `Keycloak ${label} does not belong to the configured realm.`,
    );
  }

  const backchannel = new URL(config.backchannelRealmUrl);
  backchannel.pathname = `${backchannel.pathname}${endpoint.pathname.slice(basePath.length)}`;
  backchannel.search = endpoint.search;
  return backchannel.toString();
}

/**
 * Validates a provider endpoint URL.
 * @param value - The untrusted endpoint.
 * @param label - The endpoint description.
 * @returns The parsed endpoint URL.
 */
function requiredEndpoint(value: unknown, label: string): URL {
  if (typeof value !== 'string') {
    throw new Error(`Keycloak ${label} is missing.`);
  }

  let endpoint: URL;

  try {
    endpoint = new URL(value);
  } catch {
    throw new Error(`Keycloak ${label} is invalid.`);
  }

  if (
    (endpoint.protocol !== 'https:' && endpoint.protocol !== 'http:') ||
    endpoint.username.length > 0 ||
    endpoint.password.length > 0 ||
    endpoint.hash.length > 0
  ) {
    throw new Error(`Keycloak ${label} is invalid.`);
  }

  return endpoint;
}

/**
 * Requires a nonempty string claim.
 * @param value - The untrusted claim.
 * @param name - The claim name.
 * @returns The trimmed claim value.
 */
function requiredStringClaim(value: unknown, name: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`Keycloak ${name} claim is invalid.`);
  }

  return value.trim();
}

/**
 * Reads verified realm roles from provider claims.
 * @param value - The realm access claim.
 * @returns The distinct role names.
 */
function readRealmRoles(value: unknown): readonly string[] {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return [];
  }

  const roles = (value as Record<string, unknown>).roles;

  if (
    !Array.isArray(roles) ||
    !roles.every(
      /**
       * Checks whether a realm role claim is a string.
       * @param role - One untrusted realm role claim.
       * @returns Whether the claim is a role name.
       */
      (role): role is string => typeof role === 'string',
    )
  ) {
    return [];
  }

  return [...new Set(roles)];
}

/**
 * Hashes a value with SHA-256.
 * @param value - The value to hash.
 * @returns The hexadecimal hash.
 */
function hashValue(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/**
 * Compares two hashes without leaking their content through timing.
 * @param actual - The actual hash.
 * @param expected - The expected hash.
 * @returns Whether the hashes match.
 */
function hashesMatch(actual: string, expected: string): boolean {
  const actualBuffer = Buffer.from(actual, 'hex');
  const expectedBuffer = Buffer.from(expected, 'hex');

  return (
    actualBuffer.length === expectedBuffer.length &&
    timingSafeEqual(actualBuffer, expectedBuffer)
  );
}
