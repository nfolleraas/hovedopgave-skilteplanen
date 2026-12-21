import { type ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { developmentApplicantId } from '../../common/development-applicant.js';
import { ApplicationAuthGuard } from './application-auth.guard.js';
import type { ApplicationReader } from './application-reader.js';

// TODO(auth): Temporary tests for the placeholder guard; replace this file with
// the login branch's shared authentication tests when that branch is integrated.

/**
 * Creates an HTTP execution context for the supplied server request.
 * @param request - The request made available to the guard
 * @returns The simulated HTTP context
 */
function contextFor(request: unknown): ExecutionContext {
  return {
    switchToHttp /**
     * Builds the HTTP portion of the simulated execution context.
     * @returns The simulated HTTP context
     */: () => ({
      getRequest /**
       * Returns the request supplied by the test.
       * @returns The request supplied by the test
       */: () => request,
    }),
  } as unknown as ExecutionContext;
}

describe('ApplicationAuthGuard' /**
 * Registers authentication guard tests.
 * @returns Nothing
 */, () => {
  beforeEach(
    /**
     * Starts each test without a configured development identity.
     * @returns Nothing
     */
    () => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('DEV_PROFILE_APPLICANT_ID', undefined);
    },
  );
  afterEach(
    /**
     * Restores the environment after each guard test.
     * @returns Nothing
     */
    () => {
      vi.unstubAllEnvs();
    },
  );
  it('uses the seeded applicant in development when no ID is configured' /**
   * Verifies that development falls back to the seeded applicant.
   * @returns Nothing
   */, () => {
    vi.stubEnv('NODE_ENV', 'development');
    const request: { user?: ApplicationReader } = {};
    expect(new ApplicationAuthGuard().canActivate(contextFor(request))).toBe(
      true,
    );
    expect(request.user).toEqual({ applicantId: developmentApplicantId });
  });
  it('uses the configured development applicant instead of the default' /**
   * Verifies that a configured applicant takes priority over the seed.
   * @returns Nothing
   */, () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('DEV_PROFILE_APPLICANT_ID', ' custom-applicant ');
    const request: { user?: ApplicationReader } = {};
    new ApplicationAuthGuard().canActivate(contextFor(request));
    expect(request.user).toEqual({ applicantId: 'custom-applicant' });
  });
  it('preserves an existing authenticated identity in development' /**
   * Verifies that development does not overwrite a trusted identity.
   * @returns Nothing
   */, () => {
    vi.stubEnv('NODE_ENV', 'development');
    const request = { user: { employeeNumber: 'worker' } };
    new ApplicationAuthGuard().canActivate(contextFor(request));
    expect(request.user).toEqual({ employeeNumber: 'worker' });
  });
  it('never enables the development profile in production' /**
   * Verifies that production ignores the development profile setting.
   * @returns Nothing
   */, () => {
    vi.stubEnv('DEV_PROFILE_APPLICANT_ID', 'custom-applicant');
    expect(
      /**
       * Runs the guard without a server identity in production.
       * @returns Whether the guard accepts the request
       */
      () => new ApplicationAuthGuard().canActivate(contextFor({})),
    ).toThrow(UnauthorizedException);
  });
  it('rejects a request without a server identity' /**
   * Verifies that a request without a server identity is rejected.
   * @returns Nothing
   */, () => {
    expect(
      /**
       * Runs the guard without an authenticated user.
       * @returns Whether the guard accepts the request
       */
      () => new ApplicationAuthGuard().canActivate(contextFor({})),
    ).toThrow(UnauthorizedException);
  });
  it.each([{ applicantId: 'owner' }, { employeeNumber: 'worker' }])(
    'accepts a trusted identity %j',
    /**
     * Verifies that a trusted applicant or caseworker can pass the guard.
     * @param user - The trusted identity to test
     * @returns Nothing
     */
    (user) => {
      expect(new ApplicationAuthGuard().canActivate(contextFor({ user }))).toBe(
        true,
      );
    },
  );
  it.each([{}, { applicantId: '' }, { employeeNumber: ' ' }])(
    'rejects an empty identity %j',
    /**
     * Verifies that an empty or whitespace-only identity is rejected.
     * @param user - The invalid identity to test
     * @returns Nothing
     */
    (user) => {
      expect(
        /**
         * Runs the guard with the invalid identity from the test case.
         * @returns Whether the guard accepts the supplied identity
         */
        () => new ApplicationAuthGuard().canActivate(contextFor({ user })),
      ).toThrow(UnauthorizedException);
    },
  );
  it('does not accept identity from client query parameters' /**
   * Verifies that query parameters cannot supply an applicant identity.
   * @returns Nothing
   */, () => {
    expect(
      /**
       * Runs the guard with an applicant ID supplied only in the query.
       * @returns Whether query values are accepted as identity
       */
      () =>
        new ApplicationAuthGuard().canActivate(
          contextFor({ query: { applicantId: 'owner' } }),
        ),
    ).toThrow(UnauthorizedException);
  });
});
