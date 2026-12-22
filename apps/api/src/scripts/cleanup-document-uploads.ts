import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { DocumentsService } from '../modules/documents/documents.service.js';

/**
 * Runs orphan cleanup independently of application submission.
 * @returns A promise that resolves after cleanup and connection shutdown
 */
async function cleanup(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule);
  try {
    const documents = await app.resolve(DocumentsService);
    await documents.cleanup();
  } finally {
    await app.close();
  }
}

await cleanup();
