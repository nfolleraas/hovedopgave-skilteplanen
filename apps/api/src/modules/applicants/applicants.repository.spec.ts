import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Prisma } from '../../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { ApplicantsRepository } from './applicants.repository.js';

describe('ApplicantsRepository', () => {
  const createdApplicant = {
    uuid: 'applicant-1',
    name: 'Testvirksomhed',
    type: 'Business',
  };
  const transaction = {
    applicant: { create: vi.fn().mockResolvedValue(createdApplicant) },
    auditLog: { create: vi.fn() },
  };
  const transactionClient = transaction as unknown as Prisma.TransactionClient;
  const prisma = {
    $transaction: vi.fn(
      (run: (tx: Prisma.TransactionClient) => Promise<unknown>) =>
        run(transactionClient),
    ),
  };
  const repository = new ApplicantsRepository(
    prisma as unknown as PrismaService,
  );

  const data: Prisma.ApplicantCreateInput = {
    name: 'Testvirksomhed',
    type: 'Business',
    phoneNumber: '12345678',
    email: 'test@example.com',
    cvrNumber: '87654321',
    address: { connect: { uuid: 'address-1' } },
  };

  beforeEach(() => vi.clearAllMocks());

  it('opens a registration transaction with read-committed isolation', async () => {
    const run = vi.fn().mockResolvedValue(createdApplicant);
    await expect(repository.withRegistrationTransaction(run)).resolves.toEqual(
      createdApplicant,
    );
    expect(prisma.$transaction).toHaveBeenCalledExactlyOnceWith(run, {
      isolationLevel: 'ReadCommitted',
    });
    expect(run).toHaveBeenCalledExactlyOnceWith(transactionClient);
  });

  it('writes the prepared applicant and audit record to the same transaction', async () => {
    await expect(
      repository.createApplicant(data, transactionClient),
    ).resolves.toEqual(createdApplicant);
    expect(transaction.applicant.create).toHaveBeenCalledExactlyOnceWith({
      data,
    });
    expect(transaction.auditLog.create).toHaveBeenCalledExactlyOnceWith({
      data: {
        action: 'applicant.created',
        targetApplicantId: createdApplicant.uuid,
        details: {
          applicantName: createdApplicant.name,
          type: createdApplicant.type,
        },
      },
    });
  });
});
