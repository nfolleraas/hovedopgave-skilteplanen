import type { PrismaService } from '../../prisma/prisma.service.js';
import type { JwtClaims } from '../jwt/jwt.types.js';
import { AuthorizationRepository } from './authorization.repository.js';

const claims: JwtClaims = {
  issuer: 'api',
  audience: 'web',
  subject: 'principal-1',
  actor: 'APPLICANT',
  tokenUse: 'ACCESS',
  jwtId: 'jwt-1',
  issuedAtTime: 100,
  expirationTime: 700,
};

/**
 * Defines the AuthorizationRepository unit tests.
 * @returns Nothing after registering the tests.
 */
describe('AuthorizationRepository', () => {
  const prisma = {
    applicant: { findUnique: vi.fn() },
    caseWorker: { findUnique: vi.fn() },
    administrator: { findUnique: vi.fn() },
    application: { count: vi.fn() },
    document: { count: vi.fn() },
    actor: { count: vi.fn() },
    municipality: { findFirst: vi.fn() },
  };
  const repository = new AuthorizationRepository(
    prisma as unknown as PrismaService,
  );

  /**
   * Resets the isolated test state before each scenario.
   * @returns Nothing after resetting the test state.
   */
  beforeEach(() => {
    vi.resetAllMocks();
  });

  /**
   * Resolves only active applicants.
   * @param record - The value for this parameterized scenario.
   * @returns A promise resolving after the assertions complete.
   */
  it.each([null, { isActive: false }, { isActive: true }])(
    'resolves only active applicants (%j)',
    async (record) => {
      // Arrange
      prisma.applicant.findUnique.mockResolvedValue(record);

      // Act
      const result = await repository.resolve(claims);

      // Assert
      expect(result).toEqual(
        record?.isActive
          ? { actor: 'APPLICANT', subject: 'principal-1' }
          : null,
      );
      expect(prisma.applicant.findUnique).toHaveBeenCalledExactlyOnceWith({
        where: { uuid: 'principal-1' },
        select: { isActive: true },
      });
      expect(prisma.caseWorker.findUnique).not.toHaveBeenCalled();
      expect(prisma.administrator.findUnique).not.toHaveBeenCalled();
    },
  );

  /**
   * Uses current case-worker permissions.
   * @param record - The value for this parameterized scenario.
   * @returns A promise resolving after the assertions complete.
   */
  it.each([
    null,
    { municipalityId: 10017, isSuperUser: false },
    { municipalityId: 10025, isSuperUser: true },
  ])('uses current case-worker permissions (%j)', async (record) => {
    // Arrange
    prisma.caseWorker.findUnique.mockResolvedValue(record);

    // Act
    const result = await repository.resolve({
      ...claims,
      actor: 'CASE_WORKER',
    });

    // Assert
    expect(result).toEqual(
      record
        ? { actor: 'CASE_WORKER', subject: 'principal-1', ...record }
        : null,
    );
    expect(prisma.caseWorker.findUnique).toHaveBeenCalledExactlyOnceWith({
      where: { employeeNumber: 'principal-1' },
      select: { municipalityId: true, isSuperUser: true },
    });
    expect(prisma.applicant.findUnique).not.toHaveBeenCalled();
    expect(prisma.administrator.findUnique).not.toHaveBeenCalled();
  });

  /**
   * Requires an existing administrator.
   * @param record - The value for this parameterized scenario.
   * @returns A promise resolving after the assertions complete.
   */
  it.each([null, { uuid: 'principal-1' }])(
    'requires an existing administrator (%j)',
    async (record) => {
      // Arrange
      prisma.administrator.findUnique.mockResolvedValue(record);

      // Act
      const result = await repository.resolve({
        ...claims,
        actor: 'ADMINISTRATOR',
      });

      // Assert
      expect(result).toEqual(
        record ? { actor: 'ADMINISTRATOR', subject: 'principal-1' } : null,
      );
      expect(prisma.administrator.findUnique).toHaveBeenCalledExactlyOnceWith({
        where: { uuid: 'principal-1' },
        select: { uuid: true },
      });
      expect(prisma.applicant.findUnique).not.toHaveBeenCalled();
      expect(prisma.caseWorker.findUnique).not.toHaveBeenCalled();
    },
  );

  /**
   * Applies the scope to application, document, and all actor relationships (the selected value, count: the selected value).
   * @param options - The values for this parameterized scenario.
   * @returns A promise resolving after the assertions complete.
   */
  it.each([
    { scope: { applicantId: 'applicant-1' }, count: 0 },
    { scope: { applicantId: 'applicant-1' }, count: 1 },
    { scope: { municipalityId: 10017 }, count: 0 },
    { scope: { municipalityId: 10017 }, count: 1 },
  ])(
    'applies the scope to application, document, and all actor relationships ($scope, count: $count)',
    async ({ scope, count }) => {
      // Arrange
      prisma.application.count.mockResolvedValue(count);
      prisma.document.count.mockResolvedValue(count);
      prisma.actor.count.mockResolvedValue(count);

      // Act
      const applicationAllowed = await repository.applicationAllowed(
        'case-1',
        scope,
      );
      const documentAllowed = await repository.documentAllowed(
        'document-1',
        scope,
      );
      const actorAllowed = await repository.actorAllowed('actor-1', scope);

      // Assert
      expect(applicationAllowed).toBe(count > 0);
      expect(documentAllowed).toBe(count > 0);
      expect(actorAllowed).toBe(count > 0);
      expect(prisma.application.count).toHaveBeenCalledExactlyOnceWith({
        where: { AND: [scope, { caseNumber: 'case-1' }] },
      });
      expect(prisma.document.count).toHaveBeenCalledExactlyOnceWith({
        where: { uuid: 'document-1', application: scope },
      });
      expect(prisma.actor.count).toHaveBeenCalledExactlyOnceWith({
        where: {
          uuid: 'actor-1',
          applications: { some: scope, every: scope },
          contactPersons: { every: { application: scope } },
        },
      });
    },
  );

  /**
   * Returns only the selected municipality ID.
   * @param record - The value for this parameterized scenario.
   * @returns A promise resolving after the assertions complete.
   */
  it.each([null, { id: 10017 }])(
    'returns only the selected municipality ID (%j)',
    async (record) => {
      // Arrange
      prisma.municipality.findFirst.mockResolvedValue(record);

      // Act
      const result = await repository.municipality('Odense');

      // Assert
      expect(result).toBe(record);
      expect(prisma.municipality.findFirst).toHaveBeenCalledExactlyOnceWith({
        where: { name: 'Odense' },
        select: { id: true },
      });
    },
  );
});
