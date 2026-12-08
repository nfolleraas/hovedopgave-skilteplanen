import {
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth-request.types.js';
import type { AuthorizationRepository } from './authorization.repository.js';
import { AuthorizationService } from './authorization.service.js';
import type { Principal } from './authorization.types.js';

/**
 * Defines the AuthorizationService unit tests.
 * @returns Nothing after registering the tests.
 */
describe('AuthorizationService', () => {
  let request: AuthenticatedRequest;
  const repository = {
    applicationAllowed: vi.fn(),
    documentAllowed: vi.fn(),
    actorAllowed: vi.fn(),
    municipality: vi.fn(),
  };
  let service: AuthorizationService;

  /**
   * Resets the isolated test state before each scenario.
   * @returns Nothing after resetting the test state.
   */
  beforeEach(() => {
    vi.resetAllMocks();
    request = {
      principal: { actor: 'APPLICANT', subject: 'applicant-1' },
    } as AuthenticatedRequest;
    service = new AuthorizationService(
      request,
      repository as unknown as AuthorizationRepository,
    );
  });

  /**
   * Returns the current principal and applicant ID.
   * @returns Nothing after the assertions complete.
   */
  it('returns the current principal and applicant ID', () => {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    const result = service.principal();
    const result1 = service.applicantId();
    const result2 = service.applicationScope();

    // Assert
    expect(result).toBe(request.principal);
    expect(result1).toBe('applicant-1');
    expect(result2).toEqual({ applicantId: 'applicant-1' });
  });

  /**
   * Requires authentication before resolving identity or scope.
   * @returns Nothing after the assertions complete.
   */
  it('requires authentication before resolving identity or scope', () => {
    // Arrange
    delete request.principal;

    // Act
    /**
     * Invokes the operation expected to reject invalid authentication.
     * @returns The operation result, if authentication succeeds.
     */
    const action = () => service.principal();
    /**
     * Invokes the operation expected to reject invalid authentication.
     * @returns The operation result, if authentication succeeds.
     */
    const action1 = () => service.applicantId();
    /**
     * Invokes the operation expected to reject invalid authentication.
     * @returns The operation result, if authentication succeeds.
     */
    const action2 = () => service.applicationScope();

    // Assert
    expect(action).toThrow(UnauthorizedException);
    expect(action1).toThrow(UnauthorizedException);
    expect(action2).toThrow(UnauthorizedException);
  });

  /**
   * Scopes case workers by municipality.
   * @param isSuperUser - The value for this parameterized scenario.
   * @returns Nothing after the assertions complete.
   */
  it.each([false, true])(
    'scopes case workers by municipality (superuser: %s)',
    (isSuperUser) => {
      // Arrange
      request.principal = {
        actor: 'CASE_WORKER',
        subject: 'employee-1',
        municipalityId: 10017,
        isSuperUser,
      };

      // Act
      const result = service.applicationScope();
      /**
       * Invokes the operation expected to reject invalid authentication.
       * @returns The operation result, if authentication succeeds.
       */
      const action = () => service.applicantId();

      // Assert
      expect(result).toEqual({ municipalityId: 10017 });
      expect(action).toThrow(ForbiddenException);
    },
  );

  /**
   * Does not give administrators applicant or application access.
   * @returns Nothing after the assertions complete.
   */
  it('does not give administrators applicant or application access', () => {
    // Arrange
    request.principal = { actor: 'ADMINISTRATOR', subject: 'admin-1' };

    // Act
    /**
     * Invokes the operation expected to reject invalid authentication.
     * @returns The operation result, if authentication succeeds.
     */
    const action = () => service.applicationScope();
    /**
     * Invokes the operation expected to reject invalid authentication.
     * @returns The operation result, if authentication succeeds.
     */
    const action1 = () => service.applicantId();

    // Assert
    expect(action).toThrow(ForbiddenException);
    expect(action1).toThrow(ForbiddenException);
  });

  /**
   * Checks scoped access through the selected scenario.
   * @param options - The values for this parameterized scenario.
   * @returns A promise resolving after the assertions complete.
   */
  it.each([
    {
      method: 'requireApplication',
      lookup: 'applicationAllowed',
      resource: 'Application',
      allowed: true,
    },
    {
      method: 'requireApplication',
      lookup: 'applicationAllowed',
      resource: 'Application',
      allowed: false,
    },
    {
      method: 'requireDocument',
      lookup: 'documentAllowed',
      resource: 'Document',
      allowed: true,
    },
    {
      method: 'requireDocument',
      lookup: 'documentAllowed',
      resource: 'Document',
      allowed: false,
    },
    {
      method: 'requireActor',
      lookup: 'actorAllowed',
      resource: 'Actor',
      allowed: true,
    },
    {
      method: 'requireActor',
      lookup: 'actorAllowed',
      resource: 'Actor',
      allowed: false,
    },
  ] as const)(
    'checks scoped access through $method (allowed: $allowed)',
    async ({ method, lookup, resource, allowed }) => {
      // Arrange
      repository[lookup].mockResolvedValue(allowed);

      // Act
      const result = service[method]('resource-1');

      // Assert
      if (allowed) {
        await expect(result).resolves.toBeUndefined();
      } else {
        await expect(result).rejects.toThrow(
          new NotFoundException(`${resource} not found.`),
        );
      }
      expect(repository[lookup]).toHaveBeenCalledExactlyOnceWith('resource-1', {
        applicantId: 'applicant-1',
      });
    },
  );

  /**
   * Rejects resource checks before repository access for values.
   * @param principal - The value for this parameterized scenario.
   * @returns A promise resolving after the assertions complete.
   */
  it.each([
    undefined,
    { actor: 'ADMINISTRATOR', subject: 'admin-1' },
  ] satisfies (Principal | undefined)[])(
    'rejects resource checks before repository access for %j',
    async (principal) => {
      // Arrange
      request.principal = principal;
      const error = principal ? ForbiddenException : UnauthorizedException;

      // Act
      const result = service.requireApplication('case-1');
      const result1 = service.requireDocument('document-1');
      const result2 = service.requireActor('actor-1');

      // Assert
      await expect(result).rejects.toBeInstanceOf(error);
      await expect(result1).rejects.toBeInstanceOf(error);
      await expect(result2).rejects.toBeInstanceOf(error);
      expect(repository.applicationAllowed).not.toHaveBeenCalled();
      expect(repository.documentAllowed).not.toHaveBeenCalled();
      expect(repository.actorAllowed).not.toHaveBeenCalled();
    },
  );

  /**
   * Returns null for an unsupported municipality and its ID for a match.
   * @returns A promise resolving after the assertions complete.
   */
  it('returns null for an unsupported municipality and its ID for a match', async () => {
    // Arrange
    repository.municipality
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 10017 });

    // Act
    const result = await service.municipalityId('Unknown');
    const result1 = await service.municipalityId('Odense');

    // Assert
    expect(result).toBeNull();
    expect(result1).toBe(10017);
    expect(repository.municipality).toHaveBeenNthCalledWith(1, 'Unknown');
    expect(repository.municipality).toHaveBeenNthCalledWith(2, 'Odense');
  });
});
