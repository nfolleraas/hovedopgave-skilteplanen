import type { PrismaService } from '../../prisma/prisma.service.js';
import { MitidApplicantRepository } from './mitid-applicant.repository.js';

/**
 * Defines the MitidApplicantRepository unit tests.
 * @returns Nothing after registering the tests.
 */
describe('MitidApplicantRepository', () => {
  const prisma = {
    applicant: { findFirst: vi.fn() },
    pendingRegistration: { create: vi.fn() },
  };
  const repository = new MitidApplicantRepository(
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
   * Looks up only private applicants by verified MitID key.
   * @param record - The value for this parameterized scenario.
   * @returns A promise resolving after the assertions complete.
   */
  it.each([
    null,
    { uuid: 'applicant-1', isActive: true },
    { uuid: 'applicant-1', isActive: false },
  ])(
    'looks up only private applicants by verified MitID key (%j)',
    async (record) => {
      // Arrange
      prisma.applicant.findFirst.mockResolvedValue(record);

      // Act
      const result = await repository.findPrivateByMitidKey('mitid-1');

      // Assert
      expect(result).toBe(record);
      expect(prisma.applicant.findFirst).toHaveBeenCalledExactlyOnceWith({
        where: { type: 'Private', mitIdKey: 'mitid-1' },
        select: { uuid: true, isActive: true },
      });
    },
  );

  /**
   * Looks up only business applicants by verified CVR.
   * @param record - The value for this parameterized scenario.
   * @returns A promise resolving after the assertions complete.
   */
  it.each([
    null,
    { uuid: 'business-1', isActive: true },
    { uuid: 'business-1', isActive: false },
  ])(
    'looks up only business applicants by verified CVR (%j)',
    async (record) => {
      // Arrange
      prisma.applicant.findFirst.mockResolvedValue(record);

      // Act
      const result = await repository.findBusinessByCvr('12345678');

      // Assert
      expect(result).toBe(record);
      expect(prisma.applicant.findFirst).toHaveBeenCalledExactlyOnceWith({
        where: { type: 'Business', cvrNumber: '12345678' },
        select: { uuid: true, isActive: true },
      });
    },
  );

  /**
   * Persists verified onboarding data and returns the registration.
   * @returns A promise resolving after the assertions complete.
   */
  it('persists verified onboarding data and returns the registration', async () => {
    // Arrange
    const data = {
      applicantType: 'Private' as const,
      externalIdentityKey: 'mitid-1',
      provider: 'SIGNICAT' as const,
      providerSubject: 'subject-1',
      expiresAt: new Date('2026-12-08T12:10:00Z'),
    };
    const registration = { uuid: 'pending-1', ...data };
    prisma.pendingRegistration.create.mockResolvedValue(registration);

    // Act
    const result = await repository.createPendingRegistration(data);

    // Assert
    expect(result).toBe(registration);
    expect(prisma.pendingRegistration.create).toHaveBeenCalledExactlyOnceWith({
      data,
    });
  });
});
