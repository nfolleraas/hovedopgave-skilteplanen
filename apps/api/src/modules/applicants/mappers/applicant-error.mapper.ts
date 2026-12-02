import {
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';

/**
 * Identifies unique constraints raised when writing an applicant.
 * @param error - Error from persistence
 * @returns Whether Prisma reported a unique constraint conflict
 */
export function isApplicantUniqueConflict(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

/**
 * Converts known database failures into applicant API errors.
 * @param error - Error from persistence
 * @param operation - Operation that failed
 * @returns Never returns because the mapped or original error is thrown
 */
export function mapApplicantError(
  error: unknown,
  operation: 'create' | 'update',
): never {
  const code =
    error instanceof Prisma.PrismaClientKnownRequestError
      ? error.code
      : error instanceof Prisma.PrismaClientInitializationError
        ? error.errorCode
        : undefined;

  if (code && ['P1001', 'P1002', 'P1017'].includes(code)) {
    throw new ServiceUnavailableException('Database connection unavailable', {
      cause: error,
    });
  }

  if (operation === 'update') {
    if (code === 'P2025')
      throw new NotFoundException(undefined, { cause: error });
    if (isApplicantUniqueConflict(error)) {
      // Email is the only unique field written by a profile update.
      throw new ConflictException(
        {
          message:
            'The email address cannot be used. Enter a different address.',
          fields: ['email'],
        },
        { cause: error },
      );
    }
  }

  throw error;
}
