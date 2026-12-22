import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { DocumentsService } from '../documents/documents.service.js';
import { ApplicationsRepository } from './applications.repository.js';

const dayMs = 24 * 60 * 60 * 1000;
const draftRetentionMs = 7 * dayMs;

@Injectable()
export class DraftCleanupService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DraftCleanupService.name);
  private timer?: ReturnType<typeof setTimeout>;
  private stopped = false;

  /**
   * Initializes the cleanup dependencies.
   * @param applications - The application persistence layer
   * @param moduleRef - Resolves the request-scoped document service for each run.
   * @returns The initialized service
   */
  constructor(
    private readonly applications: ApplicationsRepository,
    private readonly moduleRef: ModuleRef,
  ) {}

  /**
   * Schedules the first daily cleanup.
   * @returns Nothing
   */
  onModuleInit(): void {
    this.schedule();
  }

  /**
   * Stops scheduling cleanup when the API closes.
   * @returns Nothing
   */
  onModuleDestroy(): void {
    this.stopped = true;
    clearTimeout(this.timer);
  }

  /**
   * Schedules cleanup for the next UTC midnight.
   * @returns Nothing
   */
  private schedule(): void {
    if (this.stopped) return;
    const now = Date.now();
    const nextMidnight = (Math.floor(now / dayMs) + 1) * dayMs;
    this.timer = setTimeout(this.run.bind(this), nextMidnight - now);
    this.timer.unref();
  }

  /**
   * Removes inactive drafts, cleans orphaned uploads, and schedules the next pass.
   * @returns A promise that resolves after the cleanup attempt
   */
  private async run(): Promise<void> {
    try {
      const cutoff = new Date(Date.now() - draftRetentionMs);
      const deleted = await this.applications.deleteExpiredDrafts(cutoff);
      if (deleted) this.logger.log(`Deleted ${deleted} inactive drafts.`);
      const documents = await this.moduleRef.resolve(
        DocumentsService,
        undefined,
        { strict: false },
      );
      await documents.cleanup();
    } catch (error) {
      this.logger.error('Daily draft cleanup failed.', error);
    } finally {
      this.schedule();
    }
  }
}
