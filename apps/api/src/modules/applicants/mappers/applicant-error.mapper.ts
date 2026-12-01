import { ConflictException } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';

/**
 * Maps applicant uniqueness violations to HTTP conflicts and rethrows others.
 *
 * @param error - Error from an applicant database write.
 * @param options - Whether the edit flow can identify an invalid email field.
 */
export function mapApplicantCreateError(
  error: unknown,
  options?: { includeField: boolean },
): never {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  ) {
    // Email is the only unique field written by a profile update.
    if (options?.includeField) {
      throw new ConflictException({
        message:
          'Den angivne e-mailadresse kan ikke bruges. Indtast en anden e-mailadresse.',
        fields: ['email'],
      });
    }

    throw new ConflictException(
      'Oprettelsen kunne ikke gennemføres. Kontrollér dine oplysninger, eller kontakt support.',
    );
  }

  throw error;
}
