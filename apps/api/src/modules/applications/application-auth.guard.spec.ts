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
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('ApplicationAuthGuard', () => {
  beforeEach(() => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('DEV_PROFILE_APPLICANT_ID', undefined);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });
  it('uses the seeded applicant in development when no ID is configured', () => {
    vi.stubEnv('NODE_ENV', 'development');
    const request: { user?: ApplicationReader } = {};
    expect(new ApplicationAuthGuard().canActivate(contextFor(request))).toBe(
      true,
    );
    expect(request.user).toEqual({ applicantId: developmentApplicantId });
  });
  it('uses the configured development applicant instead of the default', () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('DEV_PROFILE_APPLICANT_ID', ' custom-applicant ');
    const request: { user?: ApplicationReader } = {};
    new ApplicationAuthGuard().canActivate(contextFor(request));
    expect(request.user).toEqual({ applicantId: 'custom-applicant' });
  });
  it('preserves an existing authenticated identity in development', () => {
    vi.stubEnv('NODE_ENV', 'development');
    const request = { user: { employeeNumber: 'worker' } };
    new ApplicationAuthGuard().canActivate(contextFor(request));
    expect(request.user).toEqual({ employeeNumber: 'worker' });
  });
  it('never enables the development profile in production', () => {
    vi.stubEnv('DEV_PROFILE_APPLICANT_ID', 'custom-applicant');
    expect(() =>
      new ApplicationAuthGuard().canActivate(contextFor({})),
    ).toThrow(UnauthorizedException);
  });
  it('rejects a request without a server identity', () => {
    expect(() =>
      new ApplicationAuthGuard().canActivate(contextFor({})),
    ).toThrow(UnauthorizedException);
  });
  it.each([{ applicantId: 'owner' }, { employeeNumber: 'worker' }])(
    'accepts a trusted identity %j',
    (user) => {
      expect(new ApplicationAuthGuard().canActivate(contextFor({ user }))).toBe(
        true,
      );
    },
  );
  it.each([{}, { applicantId: '' }, { employeeNumber: ' ' }])(
    'rejects an empty identity %j',
    (user) => {
      expect(() =>
        new ApplicationAuthGuard().canActivate(contextFor({ user })),
      ).toThrow(UnauthorizedException);
    },
  );
  it('does not accept identity from client query parameters', () => {
    expect(() =>
      new ApplicationAuthGuard().canActivate(
        contextFor({ query: { applicantId: 'owner' } }),
      ),
    ).toThrow(UnauthorizedException);
  });
});
