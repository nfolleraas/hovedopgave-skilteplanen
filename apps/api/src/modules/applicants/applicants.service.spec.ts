import {
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '../../generated/prisma/client.js';
import type { AddressService } from '../address/address.service.js';
import { ApplicantsRepository } from './applicants.repository.js';
import { ApplicantsService } from './applicants.service.js';
import type { CreateApplicantDto } from './dto/create-applicant.dto.js';

describe('ApplicantsService' /**
 * Registers applicant service tests.
 * @returns Nothing
 */, () => {
  const transaction = {} as Prisma.TransactionClient;
  const addressService = { findMatchingForApplicant: vi.fn() };
  const repository = {
    consumePendingRegistration: vi.fn(),
    findActiveProfile: vi.fn(),
    updateActiveProfile: vi.fn(),
    withRegistrationTransaction: vi.fn(
      (run: (transaction: Prisma.TransactionClient) => Promise<unknown>) =>
        run(transaction),
    ),
    createApplicant: vi.fn(async (data: Prisma.ApplicantCreateInput) => ({
      uuid: 'applicant-1',
      name: data.name,
      type: data.type,
    })),
  };

  let service: ApplicantsService;

  const validApplicant: CreateApplicantDto = {
    name: 'Testperson',
    type: 'private',
    phoneNumber: '12345678',
    email: 'Test@Example.com',
    address: {
      street: 'Vestergade',
      houseNumber: '1',
      postalCode: '8000',
      city: 'Aarhus C',
    },
  };

  beforeEach(() => {
    repository.createApplicant.mockClear();
    repository.consumePendingRegistration.mockReset().mockResolvedValue({
      applicantType: 'Private',
      externalIdentityKey: 'verified-mitid-key',
      cvrNumber: null,
    });
    addressService.findMatchingForApplicant.mockReset().mockResolvedValue(null);
    repository.findActiveProfile.mockReset();
    repository.updateActiveProfile.mockReset();
    service = new ApplicantsService(
      repository as unknown as ApplicantsRepository,
      addressService as unknown as AddressService,
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('creates a private applicant with valid data', async () => {
    const createdApplicant = {
      uuid: 'applicant-1',
      name: validApplicant.name,
      type: 'Private',
    };

    await expect(
      service.createApplicant(validApplicant, 'pending-id'),
    ).resolves.toEqual(createdApplicant);
    expect(repository.createApplicant).toHaveBeenCalledWith(
      {
        name: validApplicant.name,
        type: 'Private',
        phoneNumber: validApplicant.phoneNumber,
        email: 'test@example.com',
        cvrNumber: null,
        mitIdKey: 'verified-mitid-key',
        address: { create: validApplicant.address },
      },
      transaction,
    );
  });

  it('creates a business applicant with a valid CVR number', async () => {
    const businessApplicant: CreateApplicantDto = {
      ...validApplicant,
      type: 'business',
      cvrNumber: '12345678',
    };

    repository.consumePendingRegistration.mockResolvedValueOnce({
      applicantType: 'Business',
      cvrNumber: businessApplicant.cvrNumber,
    });
    await service.createApplicant(businessApplicant, 'pending-id');

    expect(repository.createApplicant).toHaveBeenCalledWith(
      {
        name: businessApplicant.name,
        type: 'Business',
        phoneNumber: businessApplicant.phoneNumber,
        email: 'test@example.com',
        cvrNumber: '12345678',
        mitIdKey: null,
        address: { create: businessApplicant.address },
      },
      transaction,
    );
  });

  const businessApplicant: CreateApplicantDto = {
    ...validApplicant,
    type: 'business',
    cvrNumber: '12345678',
  };
  const privateRegistration = {
    applicantType: 'Private' as const,
    externalIdentityKey: 'verified-mitid-key',
    cvrNumber: null,
  };
  const businessRegistration = {
    applicantType: 'Business' as const,
    externalIdentityKey: 'verified-employee-key',
    cvrNumber: '12345678',
  };

  it.each([
    {
      reason: 'an unavailable pending registration',
      input: validApplicant,
      registration: null,
      error: UnauthorizedException,
    },
    {
      reason: 'a business registration used for a private applicant',
      input: validApplicant,
      registration: businessRegistration,
      error: BadRequestException,
    },
    {
      reason: 'a private registration used for a business applicant',
      input: businessApplicant,
      registration: privateRegistration,
      error: BadRequestException,
    },
    {
      reason: 'a business registration without a CVR',
      input: businessApplicant,
      registration: { ...businessRegistration, cvrNumber: null },
      error: BadRequestException,
    },
    {
      reason: 'a business registration with an empty CVR',
      input: businessApplicant,
      registration: { ...businessRegistration, cvrNumber: '' },
      error: BadRequestException,
    },
    {
      reason: 'a submitted CVR that differs from the verified CVR',
      input: { ...businessApplicant, cvrNumber: '87654321' },
      registration: businessRegistration,
      error: BadRequestException,
    },
    {
      reason: 'a business applicant without a submitted CVR',
      input: { ...businessApplicant, cvrNumber: undefined },
      registration: businessRegistration,
      error: BadRequestException,
    },
    {
      reason: 'a private registration without a verified identity',
      input: validApplicant,
      registration: { ...privateRegistration, externalIdentityKey: null },
      error: BadRequestException,
    },
    {
      reason: 'a private registration with an empty verified identity',
      input: validApplicant,
      registration: { ...privateRegistration, externalIdentityKey: '' },
      error: BadRequestException,
    },
  ])(
    'rejects $reason before applicant creation',
    /**
     * Verifies registration invariant failures prevent address lookup and applicant writes.
     * @param options - The applicant input, invalid registration, and expected exception.
     * @returns A promise resolving when rejection and side-effect checks complete.
     */
    async ({ input, registration, error }): Promise<void> => {
      repository.consumePendingRegistration.mockResolvedValueOnce(registration);

      await expect(
        service.createApplicant(input, 'pending-id'),
      ).rejects.toBeInstanceOf(error);
      expect(
        repository.consumePendingRegistration,
      ).toHaveBeenCalledExactlyOnceWith('pending-id', transaction);
      expect(addressService.findMatchingForApplicant).not.toHaveBeenCalled();
      expect(repository.createApplicant).not.toHaveBeenCalled();
    },
  );

  it('connects the address found in the registration transaction', async () => {
    const existing = { uuid: 'address-1' };
    addressService.findMatchingForApplicant.mockResolvedValue(existing);

    await service.createApplicant(validApplicant, 'pending-id');

    expect(addressService.findMatchingForApplicant).toHaveBeenCalledWith(
      validApplicant.address,
      transaction,
    );
    expect(repository.createApplicant).toHaveBeenCalledWith(
      expect.objectContaining({ address: { connect: existing } }),
      transaction,
    );
  });

  it('rethrows unexpected registration errors', async () => {
    const error = new Error('Database unavailable');
    repository.createApplicant.mockRejectedValueOnce(error);

    await expect(
      service.createApplicant(validApplicant, 'pending-id'),
    ).rejects.toThrow(error);
  });

  it('omits CVR when creating a private applicant', async () => {
    await service.createApplicant(
      { ...validApplicant, cvrNumber: '12345678' },
      'pending-id',
    );

    expect(repository.createApplicant).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'Private', cvrNumber: null }),
      transaction,
    );
  });

  it('acknowledges duplicate registrations without exposing the conflict', async () => {
    repository.createApplicant.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('Duplicate applicant', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );

    await expect(
      service.createApplicant(validApplicant, 'pending-id'),
    ).resolves.toBeUndefined();
  });

  it('reports an unavailable database connection when registering', async () => {
    repository.createApplicant.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('Database unavailable', {
        code: 'P1001',
        clientVersion: 'test',
      }),
    );

    await expect(
      service.createApplicant(validApplicant, 'pending-id'),
    ).rejects.toMatchObject({
      status: 503,
    });
  });

  describe('updating the signed-in profile' /**
   * Registers tests for editing an existing applicant profile.
   * @returns Nothing
   */, () => {
    const applicantId = 'fb2e0cd3-a79b-45ed-a6fa-19f82ad03dcf';
    const profile = {
      name: 'Oprindeligt Navn',
      type: 'Private',
      email: 'kontakt@example.dk',
      phoneNumber: '12345678',
      cvrNumber: null,
    };
    const input = {
      name: 'Opdateret Navn',
      email: profile.email,
      phoneNumber: profile.phoneNumber,
    };

    beforeEach(() => {
      repository.findActiveProfile.mockResolvedValue(profile);
    });

    it('loads the signed-in profile' /**
     * Verifies that the profile lookup uses the signed-in applicant.
     * @returns A promise that resolves after the assertions
     */, async () => {
      await expect(service.getProfile(applicantId)).resolves.toEqual(profile);
      expect(repository.findActiveProfile).toHaveBeenCalledExactlyOnceWith(
        applicantId,
      );
    });

    it('returns an unchanged profile without saving', async () => {
      await expect(
        service.updateProfile(applicantId, {
          ...input,
          name: ` ${profile.name} `,
          email: profile.email.toUpperCase(),
        }),
      ).resolves.toEqual(profile);

      expect(repository.updateActiveProfile).not.toHaveBeenCalled();
    });

    it('updates only fields of the signed-in applicant', async () => {
      const updated = { ...profile, ...input };
      repository.updateActiveProfile.mockResolvedValue(updated);

      await expect(service.updateProfile(applicantId, input)).resolves.toEqual(
        updated,
      );

      expect(repository.updateActiveProfile).toHaveBeenCalledExactlyOnceWith(
        applicantId,
        'Private',
        input,
      );
    });

    it('reports an unavailable database connection', async () => {
      repository.findActiveProfile.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Database unavailable', {
          code: 'P1001',
          clientVersion: 'test',
        }),
      );

      await expect(
        service.updateProfile(applicantId, input),
      ).rejects.toMatchObject({
        status: 503,
      });
      expect(repository.updateActiveProfile).not.toHaveBeenCalled();
    });

    it('rethrows unexpected profile update errors', async () => {
      const error = new Error('Database unavailable');
      repository.updateActiveProfile.mockRejectedValue(error);

      await expect(service.updateProfile(applicantId, input)).rejects.toThrow(
        error,
      );
    });

    it('rejects a business-style name for the saved private profile', async () => {
      await expect(
        service.updateProfile(applicantId, { ...input, name: 'Eksempel A/S' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(repository.updateActiveProfile).not.toHaveBeenCalled();
    });

    it('rejects a missing applicant', async () => {
      repository.findActiveProfile.mockResolvedValue(null);

      await expect(
        service.updateProfile(applicantId, input),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.findActiveProfile).toHaveBeenCalledWith(applicantId);
      expect(repository.updateActiveProfile).not.toHaveBeenCalled();
    });
  });
});
