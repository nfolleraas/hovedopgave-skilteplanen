import { BadRequestException, NotFoundException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { developmentApplicantId } from '../../common/development-applicant.js';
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

    await expect(service.createApplicant(validApplicant)).resolves.toEqual(
      createdApplicant,
    );
    expect(repository.createApplicant).toHaveBeenCalledWith(
      {
        name: validApplicant.name,
        type: 'Private',
        phoneNumber: validApplicant.phoneNumber,
        email: 'test@example.com',
        cvrNumber: null,
        mitIdKey: null,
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

    await service.createApplicant(businessApplicant);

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

  it('connects the address found in the registration transaction', async () => {
    const existing = { uuid: 'address-1' };
    addressService.findMatchingForApplicant.mockResolvedValue(existing);

    await service.createApplicant(validApplicant);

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

    await expect(service.createApplicant(validApplicant)).rejects.toThrow(
      error,
    );
  });

  it('omits CVR when creating a private applicant', async () => {
    await service.createApplicant({ ...validApplicant, cvrNumber: '12345678' });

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
      service.createApplicant(validApplicant),
    ).resolves.toBeUndefined();
  });

  it('reports an unavailable database connection when registering', async () => {
    repository.createApplicant.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('Database unavailable', {
        code: 'P1001',
        clientVersion: 'test',
      }),
    );

    await expect(service.createApplicant(validApplicant)).rejects.toMatchObject(
      {
        status: 503,
      },
    );
  });

  describe('updating the development profile' /**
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
      vi.stubEnv('NODE_ENV', 'development');
      vi.stubEnv('DEV_PROFILE_APPLICANT_ID', applicantId);
      repository.findActiveProfile.mockResolvedValue(profile);
    });

    it('loads the seeded profile when no ID is configured' /**
     * Verifies that development uses the seeded profile when no ID is configured.
     * @returns A promise that resolves after the assertions
     */, async () => {
      vi.stubEnv('DEV_PROFILE_APPLICANT_ID', undefined);
      await expect(service.getProfile()).resolves.toEqual(profile);
      expect(repository.findActiveProfile).toHaveBeenCalledExactlyOnceWith(
        developmentApplicantId,
      );
    });

    it('returns an unchanged profile without saving', async () => {
      await expect(
        service.updateProfile({
          ...input,
          name: ` ${profile.name} `,
          email: profile.email.toUpperCase(),
        }),
      ).resolves.toEqual(profile);

      expect(repository.updateActiveProfile).not.toHaveBeenCalled();
    });

    it('updates only fields of the configured applicant', async () => {
      const updated = { ...profile, ...input };
      repository.updateActiveProfile.mockResolvedValue(updated);

      await expect(service.updateProfile(input)).resolves.toEqual(updated);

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

      await expect(service.updateProfile(input)).rejects.toMatchObject({
        status: 503,
      });
      expect(repository.updateActiveProfile).not.toHaveBeenCalled();
    });

    it('rethrows unexpected profile update errors', async () => {
      const error = new Error('Database unavailable');
      repository.updateActiveProfile.mockRejectedValue(error);

      await expect(service.updateProfile(input)).rejects.toThrow(error);
    });

    it('rejects a business-style name for the saved private profile', async () => {
      await expect(
        service.updateProfile({ ...input, name: 'Eksempel A/S' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(repository.updateActiveProfile).not.toHaveBeenCalled();
    });

    it('does not use the configured profile in production', async () => {
      vi.stubEnv('NODE_ENV', 'production');

      await expect(service.updateProfile(input)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(repository.findActiveProfile).not.toHaveBeenCalled();
      expect(repository.updateActiveProfile).not.toHaveBeenCalled();
    });
  });
});
