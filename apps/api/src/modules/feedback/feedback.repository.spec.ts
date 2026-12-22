import { Test } from '@nestjs/testing';
import { Status } from '../../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { FeedbackRepository } from './feedback.repository.js';

const comment = { category: 'title', itemId: null, message: 'Uklar titel.' };
const batch = {
  caseNumber: 'APP-1',
  employeeNumber: 'SB-1',
  comments: [comment],
  scope: { municipalityId: 7 },
};

describe('FeedbackRepository', () => {
  const transaction = {
    $queryRaw: vi.fn(),
    application: { findFirstOrThrow: vi.fn(), update: vi.fn() },
    feedback: { createMany: vi.fn() },
    auditLog: { create: vi.fn() },
    notification: { upsert: vi.fn() },
  };
  const prisma = {
    $transaction: vi.fn((run: (tx: typeof transaction) => Promise<unknown>) =>
      run(transaction),
    ),
  };
  let repository: FeedbackRepository;

  beforeEach(async () => {
    vi.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        FeedbackRepository,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    repository = module.get(FeedbackRepository);
  });

  it('saves nothing when the check fails on the locked application', async () => {
    const application = { title: 'Facade', applicantId: 'applicant-1' };
    transaction.application.findFirstOrThrow.mockResolvedValue(application);
    const error = new Error('Not under review');
    const check = vi.fn(() => {
      throw error;
    });

    await expect(repository.send(batch, check)).rejects.toBe(error);
    expect(transaction.$queryRaw).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      'APP-1',
    );
    expect(transaction.application.findFirstOrThrow).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          AND: [
            { municipalityId: 7 },
            { caseNumber: 'APP-1', status: { not: Status.Draft } },
          ],
        },
      }),
    );
    expect(check).toHaveBeenCalledExactlyOnceWith(application);
    expect(transaction.feedback.createMany).not.toHaveBeenCalled();
    expect(transaction.application.update).not.toHaveBeenCalled();
  });

  it('saves, logs and notifies, replacing the last notification', async () => {
    transaction.application.findFirstOrThrow.mockResolvedValue({
      title: 'Facade',
      applicantId: 'applicant-1',
    });

    await repository.send(batch, vi.fn());
    expect(transaction.feedback.createMany).toHaveBeenCalledExactlyOnceWith({
      data: [{ ...comment, applicationId: 'APP-1', caseWorkerId: 'SB-1' }],
    });
    expect(transaction.application.update).toHaveBeenCalledExactlyOnceWith({
      where: { caseNumber: 'APP-1' },
      data: { status: Status.ChangeRequired },
    });
    expect(transaction.auditLog.create).toHaveBeenCalledExactlyOnceWith({
      data: {
        action: 'application.feedbackSent',
        actorEmployeeNumber: 'SB-1',
        targetApplicantId: 'applicant-1',
        details: { caseNumber: 'APP-1', commentCount: 1 },
      },
    });
    expect(transaction.notification.upsert).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        where: { applicantId: 'applicant-1' },
        update: expect.objectContaining({ isRead: false }),
      }),
    );
  });

  it('skips the notification when the application has no applicant', async () => {
    transaction.application.findFirstOrThrow.mockResolvedValue({
      title: 'Facade',
      applicantId: null,
    });

    await repository.send(batch, vi.fn());
    expect(transaction.notification.upsert).not.toHaveBeenCalled();
  });
});
