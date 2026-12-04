import { vi } from 'vitest';

export const applicationScope = { applicantId: 'test-applicant' };

/**
 * Creates explicit authorization doubles for isolated domain-service tests.
 * @returns The request authorization methods with an owned application scope.
 */
export function createAuthorizationMock() {
  return {
    principal: vi
      .fn()
      .mockReturnValue({ actor: 'APPLICANT', subject: 'test-applicant' }),
    applicantId: vi.fn().mockReturnValue('test-applicant'),
    applicationScope: vi.fn().mockReturnValue(applicationScope),
    requireApplication: vi.fn().mockResolvedValue(undefined),
    requireDocument: vi.fn().mockResolvedValue(undefined),
    requireActor: vi.fn().mockResolvedValue(undefined),
    municipalityId: vi.fn().mockResolvedValue(10017),
  };
}
