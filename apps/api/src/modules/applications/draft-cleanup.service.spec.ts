import type { ModuleRef } from '@nestjs/core';
import type { ApplicationsRepository } from './applications.repository.js';
import { DraftCleanupService } from './draft-cleanup.service.js';

/**
 * Verifies the schedule, cutoff, and cancellation on shutdown.
 * @returns A promise that resolves after verifying the timer behavior
 */
async function verifyDailyCleanup(): Promise<void> {
  vi.useFakeTimers();
  const deleteExpiredDrafts = vi.fn().mockResolvedValue(0);
  const cleanup = vi.fn().mockResolvedValue(undefined);
  const service = new DraftCleanupService(
    { deleteExpiredDrafts } as unknown as ApplicationsRepository,
    { resolve: vi.fn().mockResolvedValue({ cleanup }) } as unknown as ModuleRef,
  );

  try {
    vi.setSystemTime(new Date('2026-12-18T23:59:59Z'));
    service.onModuleInit();
    await vi.advanceTimersByTimeAsync(999);
    expect(deleteExpiredDrafts).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(deleteExpiredDrafts).toHaveBeenCalledExactlyOnceWith(
      new Date('2026-12-12T00:00:00Z'),
    );
    expect(cleanup).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000);
    expect(deleteExpiredDrafts).toHaveBeenLastCalledWith(
      new Date('2026-12-13T00:00:00Z'),
    );

    service.onModuleDestroy();
    await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000);
    expect(deleteExpiredDrafts).toHaveBeenCalledTimes(2);
  } finally {
    service.onModuleDestroy();
    vi.useRealTimers();
  }
}

it(
  'checks daily at UTC midnight using a seven-day inactivity cutoff',
  verifyDailyCleanup,
);
