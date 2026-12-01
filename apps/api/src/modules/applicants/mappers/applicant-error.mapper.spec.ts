import { ConflictException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { Prisma } from '../../../generated/prisma/client.js';
import { mapApplicantCreateError } from './applicant-error.mapper.js';

describe('mapApplicantCreateError', () => {
  it.each(['email', 'cvrNumber', 'somethingElse'])(
    'returns the same public error for a unique constraint on %s',
    (target) => {
      const error = new Prisma.PrismaClientKnownRequestError('duplicate', {
        code: 'P2002',
        clientVersion: 'test',
        meta: { target: [target] },
      });

      expect(() => mapApplicantCreateError(error)).toThrow(ConflictException);
      expect(() => mapApplicantCreateError(error)).toThrow(
        'Oprettelsen kunne ikke gennemføres. Kontrollér dine oplysninger, eller kontakt support.',
      );
    },
  );

  it('identifies the email field when saving a profile', () => {
    const error = new Prisma.PrismaClientKnownRequestError('duplicate', {
      code: 'P2002',
      clientVersion: 'test',
      meta: { target: ['email'] },
    });

    expect(() =>
      mapApplicantCreateError(error, { includeField: true }),
    ).toThrow(
      expect.objectContaining({
        response: {
          message:
            'Den angivne e-mailadresse kan ikke bruges. Indtast en anden e-mailadresse.',
          fields: ['email'],
        },
      }),
    );
  });

  it('rethrows non-Prisma errors unchanged', () => {
    expect(() => mapApplicantCreateError(new Error('boom'))).toThrow('boom');
  });
});
